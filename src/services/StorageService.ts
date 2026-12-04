import { createHash } from 'node:crypto'
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { env } from '@/config'
import type { MediaVariant } from '@/types/image'
import type { MediaUrl, StorageConfig } from '@/types/storage'

export default class StorageService {
  private internal: S3Client | null = null
  private external: S3Client | null = null
  private readonly config: StorageConfig

  constructor(config: StorageConfig = {}) {
    this.config = config
  }

  private get bucket(): string {
    return this.config.bucket ?? env.S3_BUCKET
  }

  private build(endpoint: string): S3Client {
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

  client(): S3Client {
    if (!this.internal) {
      this.internal = this.build(this.config.endpoint ?? env.S3_ENDPOINT)
    }
    return this.internal
  }

  signer(): S3Client {
    if (!this.external) {
      const publicEndpoint =
        this.config.publicEndpoint ?? env.S3_PUBLIC_ENDPOINT ?? env.S3_ENDPOINT
      const internalEndpoint = this.config.endpoint ?? env.S3_ENDPOINT
      this.external =
        publicEndpoint === internalEndpoint ? this.client() : this.build(publicEndpoint)
    }
    return this.external
  }

  override(client: S3Client | null): void {
    this.internal = client
    this.external = client
  }

  key(id: number | string, name: string, ext: string = 'jpg'): string {
    return `observations/${String(id).trim()}/${name}.${ext}`
  }

  hashed(
    id: number | string,
    variant: MediaVariant,
    content: Buffer,
    ext: string = 'jpg',
  ): string {
    const hash = createHash('sha256').update(content).digest('hex').slice(0, 12)
    return `observations/${String(id).trim()}/${variant}-${hash}.${ext}`
  }

  async upload(
    key: string,
    body: Buffer,
    mime: string = 'image/jpeg',
    bucket: string = this.bucket,
  ): Promise<void> {
    await this.client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: mime,
        ContentDisposition: 'inline',
        CacheControl: env.IMMUTABLE_CACHE_CONTROL,
      }),
    )
  }

  async sign(
    key: string,
    bucket: string = this.bucket,
    ttl: number = this.config.downloadUrlTtlSec ?? env.S3_DOWNLOAD_URL_TTL_SEC,
  ): Promise<MediaUrl> {
    const cdnBase = this.config.cdnBaseUrl ?? env.CDN_BASE_URL
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString()

    if (cdnBase) {
      const base = cdnBase.replace(/\/+$/, '')
      const cleanKey = key.replace(/^\/+/, '')
      return {
        url: `${base}/${cleanKey}`,
        expiresIn: ttl,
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

    const url = await getSignedUrl(this.signer(), command, { expiresIn: ttl })
    const redirectMaxAge = Math.max(0, ttl - 30)

    return {
      url,
      expiresIn: ttl,
      expiresAt,
      cacheControl: `private, max-age=${redirectMaxAge}`,
    }
  }

  async remove(keys: string[], bucket: string = this.bucket): Promise<void> {
    const unique = [...new Set(keys.map((key) => key.trim()).filter((key) => key.length > 0))]
    if (unique.length === 0) return

    const client = this.client()
    for (let i = 0; i < unique.length; i += 1000) {
      const batch = unique.slice(i, i + 1000)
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

  async healthy(bucket: string = this.bucket): Promise<boolean> {
    try {
      await this.client().send(new HeadBucketCommand({ Bucket: bucket }))
      return true
    } catch {
      return false
    }
  }
}

export const storageService = new StorageService()
