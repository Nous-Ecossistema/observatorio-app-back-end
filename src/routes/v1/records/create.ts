import { Method } from '@asterflow/router'
import '@asterflow/multipart'
import { env } from '@/config/EnvConfig'
import { AppDataSource } from '@/database/datasource'
import Category from '@/database/entity/Category.entity'
import ImageFile from '@/database/entity/ImageFile.entity'
import Observation from '@/database/entity/Observation.entity'
import { createRecordMultipartSchema } from '@/schemas/record'
import { imageProcessor } from '@/services/ImageProcessor'
import { storageService } from '@/services/StorageService'

export const createRecord = new Method()
  .type(Method.POST)
  .multipart({
    file: {
      mimeTypes: ['image/jpeg'],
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
    if (!imageProcessor.isJpeg(fileBuffer)) {
      return response.status(415).json({
        error: 'UNSUPPORTED_MEDIA_TYPE',
        code: 'INVALID_MIME_TYPE',
        message: 'Apenas imagens JPEG válidas são aceitas',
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

        const { originalKey } = storageService.objectKeys(obs.id)
        await storageService.putJpeg(originalKey, fileBuffer, env.S3_BUCKET)

        const image = ImageFile.create({
          observation: obs,
          bucket: env.S3_BUCKET,
          objectKey: originalKey,
          processedKey: null,
          thumbnailKey: null,
          mimeType: 'image/jpeg',
          sizeBytes: fileBuffer.length,
          width: null,
          height: null,
        })
        await manager.save(image)

        obs.imageFile = image
        return obs
      })
    } catch {
      return response.serviceUnavailable({
        error: 'SERVICE_UNAVAILABLE',
        code: 'STORAGE_UNAVAILABLE',
        message: 'Serviço de armazenamento indisponível',
      })
    }

    imageProcessor.schedule(saved.id, fileBuffer)

    return response.status(202).json({
      message: 'Observação registrada e enfileirada para processamento',
      data: {
        ...saved,
        category: saved.category?.code ?? '',
        date: saved.observedAt.toISOString(),
        image: saved.imageFile?.objectKey ?? '',
        processed_image: null,
        thumbnail: null,
        metadata_revision: saved.metadataRevision,
        width: null,
        height: null,
      },
    })
  })
