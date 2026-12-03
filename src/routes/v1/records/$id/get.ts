import { Method } from '@asterflow/router'
import Observation from '@/database/entity/Observation.entity'
import { RecordId } from '@/middlewares/RecordId'

export const getRecord = new Method()
  .use(RecordId)
  .handler(async ({ id, response }) => {
    const obs = await Observation.findOne({
      where: { id },
      relations: { category: true, imageFile: true },
    })
    if (!obs) {
      return response.notFound({
        error: 'NOT_FOUND',
        code: 'RECORD_NOT_FOUND',
        message: 'Registro não encontrado',
      })
    }

    const ready = obs.status === 'ready'
    return response.success({
      message: 'Registro obtido com sucesso',
      data: {
        ...obs,
        category: obs.category?.code ?? '',
        date: obs.observedAt.toISOString(),
        image: obs.imageFile?.objectKey ?? '',
        processed_image: ready && obs.imageFile?.processedKey ? `/v1/records/${obs.id}/media/processed` : null,
        thumbnail: ready && obs.imageFile?.thumbnailKey ? `/v1/records/${obs.id}/media/thumbnail` : null,
        metadata_revision: obs.metadataRevision,
        width: obs.imageFile?.width ?? null,
        height: obs.imageFile?.height ?? null,
      },
    })
  })
