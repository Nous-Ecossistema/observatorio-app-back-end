import { Method } from '@asterflow/router'
import Observation from '@/database/entity/Observation.entity'
import { mediaQuerySchema } from '@/schemas/media'
import { recordParamsSchema } from '@/schemas/record'
import { storageService } from '@/services/StorageService'

export default new Method()
  .params(recordParamsSchema)
  .query(mediaQuerySchema)
  .handler(async ({ params: { id }, query: { variant }, response }) => {
    const observation = await Observation.findOne({
      where: { id },
      relations: { imageFile: true },
    })
    if (!observation) {
      return response.notFound({
        error: 'NOT_FOUND',
        code: 'RECORD_NOT_FOUND',
        message: 'Registro não encontrado',
      })
    }

    const key =
      variant === 'processed'
        ? observation.imageFile?.processedKey
        : observation.imageFile?.thumbnailKey
    if (observation.status !== 'ready' || !key || !observation.imageFile) {
      return response.status(409).json({
        error: 'CONFLICT',
        code: 'MEDIA_NOT_READY',
        message:
          variant === 'processed'
            ? 'A imagem processada ainda não está disponível'
            : 'A miniatura da imagem ainda não está disponível',
      })
    }

    try {
      const { url, cacheControl } = await storageService.sign(key, observation.imageFile.bucket)
      return response
        .status(302)
        .setHeader('Location', url)
        .setHeader('Cache-Control', cacheControl)
        .send('')
    } catch {
      return response.serviceUnavailable({
        error: 'SERVICE_UNAVAILABLE',
        code: 'STORAGE_UNAVAILABLE',
        message: 'Serviço de armazenamento indisponível',
      })
    }
  })
