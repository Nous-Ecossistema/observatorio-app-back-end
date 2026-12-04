import { Method } from '@asterflow/router'
import '@asterflow/multipart'
import { env } from '@/config'
import { AppDataSource } from '@/database/datasource'
import Category from '@/database/entity/Category.entity'
import ImageFile from '@/database/entity/ImageFile.entity'
import Observation from '@/database/entity/Observation.entity'
import { createRecordMultipartSchema } from '@/schemas/record'
import ImageProcessor, { imageProcessor } from '@/services/ImageProcessor'
import { storageService } from '@/services/StorageService'

export const createRecord = new Method()
  .type(Method.POST)
  .multipart({
    file: {
      mimeTypes: [...ImageProcessor.MIMES],
      maxSize: env.UPLOAD_MAX_BYTES,
      required: true,
    },
  })
  .schema(createRecordMultipartSchema)
  .handler(async ({ request, schema, response }) => {
    const { metadata } = schema
    const file = request.getFile('file')
    if (!file) {
      return response.badRequest({
        error: 'BAD_REQUEST',
        code: 'FILE_REQUIRED',
        message: 'O arquivo de imagem (campo "file") é obrigatório',
      })
    }

    const fileBuffer = await file.toBuffer()
    if (fileBuffer.length === 0) {
      return response.badRequest({
        error: 'BAD_REQUEST',
        code: 'FILE_REQUIRED',
        message: 'O arquivo de imagem não pode estar vazio',
      })
    }
    const imageInfo = await imageProcessor.inspect(fileBuffer)
    if (!imageInfo) {
      return response.status(415).json({
        error: 'UNSUPPORTED_MEDIA_TYPE',
        code: 'INVALID_MIME_TYPE',
        message: 'Formato de imagem não suportado (aceitos: JPEG, PNG, WebP, AVIF, GIF, HEIF, TIFF)',
      })
    }

    const category = await Category.findOneBy({ code: metadata.category })
    if (!category) {
      return response.validationError({
        error: 'VALIDATION_ERROR',
        code: 'INVALID_CATEGORY',
        message: `Categoria inválida: ${metadata.category}`,
      })
    }

    const title = (metadata.title?.trim() || metadata.description.trim().replace(/\s+/g, ' '))
      .slice(0, 80)
      .trim()

    let uploadedKey: string | null = null
    let storageFailed = false
    let saved: Observation
    try {
      saved = await AppDataSource.transaction(async (manager) => {
        const obs = Observation.create({
          category,
          title,
          description: metadata.description,
          observedAt: metadata.date,
          location: metadata.location ?? null,
          latitude: metadata.latitude ?? null,
          longitude: metadata.longitude ?? null,
          accuracy: metadata.accuracy ?? null,
          status: 'queued',
          error: null,
          version: 1,
          metadataRevision: 1,
        })
        await manager.save(obs)

        const originalKey = storageService.key(obs.id, 'original', imageInfo.ext)
        try {
          await storageService.upload(originalKey, fileBuffer, imageInfo.mime, env.S3_BUCKET)
          uploadedKey = originalKey
        } catch (err) {
          storageFailed = true
          throw err
        }

        const image = ImageFile.create({
          observation: obs,
          bucket: env.S3_BUCKET,
          objectKey: originalKey,
          processedKey: null,
          thumbnailKey: null,
          mimeType: imageInfo.mime,
          sizeBytes: fileBuffer.length,
          width: imageInfo.width,
          height: imageInfo.height,
        })
        await manager.save(image)

        obs.imageFile = image
        return obs
      })
    } catch (err) {
      if (uploadedKey) {
        await storageService.remove([uploadedKey], env.S3_BUCKET).catch(() => {})
      }
      if (storageFailed) {
        return response.serviceUnavailable({
          error: 'SERVICE_UNAVAILABLE',
          code: 'STORAGE_UNAVAILABLE',
          message: 'Serviço de armazenamento indisponível',
        })
      }
      console.error('[createRecord] Failed to persist observation:', err)
      return response.status(500).json({
        error: 'INTERNAL_SERVER_ERROR',
        code: 'DATABASE_ERROR',
        message: 'Erro ao salvar a observação',
      })
    }

    imageProcessor.enqueue(saved.id, fileBuffer)

    const { imageFile, observedAt, metadataRevision, deletedAt: _, ...record } = saved
    return response.status(202).json({
      message: 'Observação registrada e enfileirada para processamento',
      data: {
        ...record,
        category: saved.category?.code ?? '',
        date: observedAt.toISOString(),
        image: imageFile?.objectKey ?? '',
        processed_image: null,
        thumbnail: null,
        metadata_revision: metadataRevision,
        width: imageFile?.width ?? null,
        height: imageFile?.height ?? null,
      },
    })
  })
