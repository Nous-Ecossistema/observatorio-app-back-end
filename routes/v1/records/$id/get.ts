import { Method } from '@asterflow/router'
import Observation from '@/database/entity/Observation.entity'
import { recordParamsSchema } from '@/schemas/record'

export const getRecord = new Method()
  .params(recordParamsSchema)
  .handler(async ({ params: { id }, response }) => {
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

    const { imageFile, observedAt, metadataRevision, deletedAt: _, ...record } = obs
    const ready = obs.status === 'ready'
    return response.success({
      message: 'Registro obtido com sucesso',
      data: {
        ...record,
        category: obs.category?.code ?? '',
        date: observedAt.toISOString(),
        image: imageFile?.objectKey ?? '',
        processed_image: ready && imageFile?.processedKey ? `/v1/records/${obs.id}/media?variant=processed` : null,
        thumbnail: ready && imageFile?.thumbnailKey ? `/v1/records/${obs.id}/media?variant=thumbnail` : null,
        metadata_revision: metadataRevision,
        width: imageFile?.width ?? null,
        height: imageFile?.height ?? null,
      },
    })
  })
