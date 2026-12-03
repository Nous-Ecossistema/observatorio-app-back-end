import type { AsterResponse } from '@asterflow/response'
import Observation from '@/database/entity/Observation.entity'
import { storageService } from '@/services/StorageService'

type MediaVariant = 'processed' | 'thumbnail'

const NOT_READY_MESSAGE: Record<MediaVariant, string> = {
  processed: 'A imagem processada ainda não está disponível',
  thumbnail: 'A miniatura da imagem ainda não está disponível',
}

export default class MediaRedirect {
  static async send(
    id: number,
    variant: MediaVariant,
    response: AsterResponse,
  ): Promise<AsterResponse> {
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
        message: NOT_READY_MESSAGE[variant],
      })
    }

    try {
      const { url, cacheControl } = await storageService.downloadUrl(key, observation.imageFile.bucket)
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
  }
}
