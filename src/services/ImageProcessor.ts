import sharp from 'sharp'
import { env } from '@/config/EnvConfig'
import { AppDataSource } from '@/database/datasource'
import ImageFile from '@/database/entity/ImageFile.entity'
import Observation from '@/database/entity/Observation.entity'
import { StorageService, storageService } from '@/services/StorageService'

export interface ProcessedJpegVariants {
  processed: Buffer
  thumbnail: Buffer
  width: number
  height: number
}

export class ImageProcessor {
  constructor(private readonly storage: StorageService) {}

  isJpeg(buffer: Buffer): boolean {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  }

  async processVariants(input: Buffer): Promise<ProcessedJpegVariants> {
    if (!this.isJpeg(input)) {
      throw new Error('Invalid JPEG buffer: missing JPEG magic bytes')
    }

    const [processedResult, thumbnail] = await Promise.all([
      sharp(input)
        .rotate()
        .resize({
          width: env.PROCESSED_MAX_SIDE,
          height: env.PROCESSED_MAX_SIDE,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: env.PROCESSED_QUALITY })
        .toBuffer({ resolveWithObject: true }),
      sharp(input)
        .rotate()
        .resize({
          width: env.THUMBNAIL_WIDTH,
          withoutEnlargement: true,
        })
        .jpeg({ quality: env.THUMBNAIL_QUALITY })
        .toBuffer(),
    ])

    return {
      processed: processedResult.data,
      thumbnail,
      width: processedResult.info.width,
      height: processedResult.info.height,
    }
  }

  async processObservation(observationId: number, originalBuffer: Buffer): Promise<void> {
    try {
      await Observation.update(
        { id: observationId },
        { status: 'processing', error: null },
      )

      const variants = await this.processVariants(originalBuffer)
      const existingImage = await ImageFile.findOne({
        where: { observation: { id: observationId } },
        select: { id: true, bucket: true },
      })

      const bucket = existingImage?.bucket ?? env.S3_BUCKET
      const processedKey = this.storage.versionedKey(observationId, 'processed', variants.processed)
      const thumbnailKey = this.storage.versionedKey(observationId, 'thumbnail', variants.thumbnail)

      await Promise.all([
        this.storage.putJpeg(processedKey, variants.processed, bucket),
        this.storage.putJpeg(thumbnailKey, variants.thumbnail, bucket),
      ])

      await AppDataSource.transaction(async (manager) => {
        await manager.update(
          ImageFile,
          { observation: { id: observationId } },
          {
            processedKey,
            thumbnailKey,
            width: variants.width,
            height: variants.height,
          },
        )

        const observation = await manager.findOneBy(Observation, { id: observationId })
        await manager.update(
          Observation,
          { id: observationId },
          {
            status: 'ready',
            error: null,
            version: (observation?.version ?? 1) + 1,
          },
        )
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      try {
        await Observation.update(
          { id: observationId },
          { status: 'failed', error: message },
        )
      } catch (updateErr) {
        console.error(
          `[ImageProcessor] Failed to persist error state for observation ${observationId}:`,
          updateErr,
        )
      }
    }
  }

  schedule(observationId: number, originalBuffer: Buffer): void {
    setImmediate(() => {
      void this.processObservation(observationId, originalBuffer).catch((err) => {
        console.error(
          `[ImageProcessor] Unhandled error scheduling observation ${observationId}:`,
          err,
        )
      })
    })
  }
}

export const imageProcessor = new ImageProcessor(storageService)
