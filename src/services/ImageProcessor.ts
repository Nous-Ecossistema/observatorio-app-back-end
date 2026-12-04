import sharp from 'sharp'
import { env } from '@/config'
import { AppDataSource } from '@/database/datasource'
import ImageFile from '@/database/entity/ImageFile.entity'
import Observation from '@/database/entity/Observation.entity'
import StorageService, { storageService } from '@/services/StorageService'
import type { ImageFormat, ImageInfo, ImageVariant, ProcessedImage } from '@/types/image'

const FORMATS = new Map<string, { format: ImageFormat; mime: string; ext: string }>([
  ['jpeg', { format: 'jpeg', mime: 'image/jpeg', ext: 'jpg' }],
  ['png', { format: 'png', mime: 'image/png', ext: 'png' }],
  ['webp', { format: 'webp', mime: 'image/webp', ext: 'webp' }],
  ['avif', { format: 'avif', mime: 'image/avif', ext: 'avif' }],
  ['gif', { format: 'gif', mime: 'image/gif', ext: 'gif' }],
  ['heif', { format: 'heif', mime: 'image/heif', ext: 'heif' }],
  ['tiff', { format: 'tiff', mime: 'image/tiff', ext: 'tiff' }],
])

export default class ImageProcessor {
  static readonly MIMES: readonly string[] = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/gif',
    'image/heic',
    'image/heif',
    'image/tiff',
  ]

  constructor(private readonly storage: StorageService) {}

  async inspect(input: Buffer): Promise<ImageInfo | null> {
    if (input.length === 0) return null

    try {
      const meta = await sharp(input).metadata()
      if (!meta.format || !meta.width || !meta.height) return null

      const resolved =
        meta.format === 'heif' && meta.compression === 'av1' ? 'avif' : meta.format
      const entry = FORMATS.get(resolved)
      if (!entry) return null

      return { ...entry, width: meta.width, height: meta.height }
    } catch {
      return null
    }
  }

  async optimize(input: Buffer): Promise<ImageVariant> {
    const { data, info } = await sharp(input)
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize({
        width: env.PROCESSED_MAX_SIDE,
        height: env.PROCESSED_MAX_SIDE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: env.PROCESSED_QUALITY, mozjpeg: true })
      .toBuffer({ resolveWithObject: true })

    return { buffer: data, width: info.width, height: info.height, mime: 'image/jpeg' }
  }

  async thumbnail(input: Buffer): Promise<ImageVariant> {
    const { data, info } = await sharp(input)
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize({
        width: env.THUMBNAIL_WIDTH,
        withoutEnlargement: true,
      })
      .jpeg({ quality: env.THUMBNAIL_QUALITY, mozjpeg: true })
      .toBuffer({ resolveWithObject: true })

    return { buffer: data, width: info.width, height: info.height, mime: 'image/jpeg' }
  }

  async transform(input: Buffer): Promise<ProcessedImage> {
    const info = await this.inspect(input)
    if (!info) {
      throw new Error('Unsupported or invalid image buffer')
    }

    const [processed, thumb] = await Promise.all([
      this.optimize(input),
      this.thumbnail(input),
    ])

    return {
      processed: processed.buffer,
      thumbnail: thumb.buffer,
      width: processed.width,
      height: processed.height,
    }
  }

  async process(id: number, input: Buffer): Promise<void> {
    try {
      await Observation.update({ id }, { status: 'processing', error: null })

      const variants = await this.transform(input)
      const existing = await ImageFile.findOne({
        where: { observation: { id } },
        select: { id: true, bucket: true },
      })

      const bucket = existing?.bucket ?? env.S3_BUCKET
      const processedKey = this.storage.hashed(id, 'processed', variants.processed)
      const thumbnailKey = this.storage.hashed(id, 'thumbnail', variants.thumbnail)

      await Promise.all([
        this.storage.upload(processedKey, variants.processed, 'image/jpeg', bucket),
        this.storage.upload(thumbnailKey, variants.thumbnail, 'image/jpeg', bucket),
      ])

      await AppDataSource.transaction(async (manager) => {
        await manager.update(
          ImageFile,
          { observation: { id } },
          {
            processedKey,
            thumbnailKey,
            width: variants.width,
            height: variants.height,
          },
        )

        await manager.update(
          Observation,
          { id },
          {
            status: 'ready',
            error: null,
            version: () => '"version" + 1',
          },
        )
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      try {
        await Observation.update({ id }, { status: 'failed', error: message })
      } catch (updateErr) {
        console.error(`[ImageProcessor] Failed to persist error state for observation ${id}:`, updateErr)
      }
    }
  }

  enqueue(id: number, input: Buffer): void {
    setImmediate(() => {
      void this.process(id, input).catch((err) => {
        console.error(`[ImageProcessor] Unhandled error processing observation ${id}:`, err)
      })
    })
  }
}

export const imageProcessor = new ImageProcessor(storageService)
