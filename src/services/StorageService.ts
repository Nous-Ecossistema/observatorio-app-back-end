import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { env } from '@/config/EnvConfig'

export interface S3StorageConfig {
  endpoint?: string
  publicEndpoint?: string
  cdnBaseUrl?: string
  region?: string
  accessKeyId?: string
  secretAccessKey?: string
  forcePathStyle?: boolean
  bucket?: string
  downloadUrlTtlSec?: number
}

export interface ObservationObjectKeys {
  originalKey: string
  processedKey: string
  thumbnailKey: string
}

export interface MediaDownloadUrl {
  url: string
  expiresIn: number
  expiresAt: string
  cacheControl: string
}

export class StorageService {
  private client: S3Client | null = null
  private publicClient: S3Client | null = null
  private readonly config: S3StorageConfig

  constructor(config: S3StorageConfig = {}) {
    this.config = config
  }

  private get defaultBucket(): string {
    return this.config.bucket ?? env.S3_BUCKET
  }

  private createClient(endpoint: string): S3Client {
    return new S3Client({
      endpoint,
      region: this.config.region ?? env.S3_REGION,
      forcePathStyle: this.config.forcePathStyle ?? env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: this.config.accessKeyId ?? env.S3_ACCESS_KEY_ID,
        secretAccessKey: this.config.secretAccessKey ?? env.S3_SECRET_ACCESS_KEY,
      },
    })
  }

  getClient(): S3Client {
    if (!this.client) {
      this.client = this.createClient(this.config.endpoint ?? env.S3_ENDPOINT)
    }
    return this.client
  }

  signingClient(): S3Client {
    if (!this.publicClient) {
      const publicEndpoint =
        this.config.publicEndpoint ?? env.S3_PUBLIC_ENDPOINT ?? env.S3_ENDPOINT
      const internalEndpoint = this.config.endpoint ?? env.S3_ENDPOINT
      this.publicClient =
        publicEndpoint === internalEndpoint ? this.getClient() : this.createClient(publicEndpoint)
    }
    return this.publicClient
  }

  setClient(client: S3Client | null): void {
    this.client = client
    this.publicClient = client
  }

  objectKeys(observationId: number | string): ObservationObjectKeys {
    const id = String(observationId).trim()
    return {
      originalKey: `observations/${id}/original.jpg`,
      processedKey: `observations/${id}/processed.jpg`,
      thumbnailKey: `observations/${id}/thumbnail.jpg`,
    }
  }

  versionedKey(observationId: number | string, variant: 'processed' | 'thumbnail', content: Buffer): string {
    const id = String(observationId).trim()
    const hash = createHash('sha256').update(content).digest('hex').slice(0, 12)
    return `observations/${id}/${variant}-${hash}.jpg`
  }

  async putJpeg(key: string, body: Buffer, bucket: string = this.defaultBucket): Promise<void> {
    await this.getClient().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: 'image/jpeg',
        ContentDisposition: 'inline',
        CacheControl: env.IMMUTABLE_CACHE_CONTROL,
      }),
    )
  }

  async downloadUrl(
    key: string,
    bucket: string = this.defaultBucket,
    expiresIn: number = this.config.downloadUrlTtlSec ?? env.S3_DOWNLOAD_URL_TTL_SEC,
  ): Promise<MediaDownloadUrl> {
    const cdnBase = this.config.cdnBaseUrl ?? env.CDN_BASE_URL
    const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString()

    if (cdnBase) {
      const normalizedBase = cdnBase.replace(/\/+$/, '')
      const normalizedKey = key.replace(/^\/+/, '')
      return {
        url: `${normalizedBase}/${normalizedKey}`,
        expiresIn,
        expiresAt,
        cacheControl: env.IMMUTABLE_CACHE_CONTROL,
      }
    }

    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentType: 'image/jpeg',
      ResponseContentDisposition: 'inline',
      ResponseCacheControl: env.IMMUTABLE_CACHE_CONTROL,
    })

    const url = await getSignedUrl(this.signingClient(), command, { expiresIn })
    const redirectMaxAge = Math.max(0, expiresIn - 30)

    return {
      url,
      expiresIn,
      expiresAt,
      cacheControl: `private, max-age=${redirectMaxAge}`,
    }
  }

  async readBuffer(key: string, bucket: string = this.defaultBucket): Promise<Buffer> {
    const response = await this.getClient().send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    )

    const body = response.Body
    if (!body) {
      throw new Error(`Empty S3 object body for key: ${key}`)
    }

    if (typeof body.transformToByteArray === 'function') {
      const bytes = await body.transformToByteArray()
      return Buffer.from(bytes)
    }

    if (body instanceof Uint8Array) {
      return Buffer.from(body)
    }

    const chunks: Buffer[] = []
    for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk))
    }
    return Buffer.concat(chunks)
  }

  async readStream(
    key: string,
    bucket: string = this.defaultBucket,
  ): Promise<ReadableStream<Uint8Array>> {
    const response = await this.getClient().send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    )

    const body = response.Body
    if (!body) {
      throw new Error(`Empty S3 object body for key: ${key}`)
    }

    if (typeof body.transformToWebStream === 'function') {
      return body.transformToWebStream() as ReadableStream<Uint8Array>
    }

    if (body instanceof ReadableStream) {
      return body as ReadableStream<Uint8Array>
    }

    if (body instanceof Readable) {
      return Readable.toWeb(body) as ReadableStream<Uint8Array>
    }

    throw new Error(`Unsupported S3 object body stream for key: ${key}`)
  }

  async deleteKeys(keys: string[], bucket: string = this.defaultBucket): Promise<void> {
    const uniqueKeys = [...new Set(keys.map((key) => key.trim()).filter((key) => key.length > 0))]
    if (uniqueKeys.length === 0) {
      return
    }

    const client = this.getClient()
    const batchSize = 1000
    for (let i = 0; i < uniqueKeys.length; i += batchSize) {
      const batch = uniqueKeys.slice(i, i + batchSize)
      await client.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: {
            Objects: batch.map((Key) => ({ Key })),
            Quiet: true,
          },
        }),
      )
    }
  }

  async isAvailable(bucket: string = this.defaultBucket): Promise<boolean> {
    try {
      await this.getClient().send(
        new HeadBucketCommand({
          Bucket: bucket,
        }),
      )
      return true
    } catch {
      return false
    }
  }
}

export const storageService = new StorageService()
