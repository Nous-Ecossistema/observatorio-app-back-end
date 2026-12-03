import { Method } from '@asterflow/router'
import type { QueryDeepPartialEntity } from 'typeorm'
import Observation from '@/database/entity/Observation.entity'
import { RecordId } from '@/middlewares/RecordId'
import { updateLocationSchema } from '@/schemas/location'

export default new Method()
  .type(Method.PATCH)
  .use(RecordId)
  .schema(updateLocationSchema)
  .handler(async ({ id, schema, response }) => {
    const { location, latitude, longitude, accuracy, expected_revision } = schema
    const existing = await Observation.findOneBy({ id })
    if (!existing) {
      return response.notFound({
        error: 'NOT_FOUND',
        code: 'RECORD_NOT_FOUND',
        message: 'Registro não encontrado',
      })
    }

    const patch: QueryDeepPartialEntity<Observation> = {
      metadataRevision: expected_revision + 1,
      version: existing.version + 1,
    }
    if (location !== undefined) patch.location = location
    if (latitude !== undefined) patch.latitude = latitude
    if (longitude !== undefined) patch.longitude = longitude
    if (accuracy !== undefined) patch.accuracy = accuracy

    const result = await Observation.update({ id, metadataRevision: expected_revision }, patch)
    if ((result.affected ?? 0) === 0) {
      return response.status(409).json({
        error: 'CONFLICT',
        code: 'REVISION_CONFLICT',
        message: 'Conflito de revisão de metadados',
      })
    }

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
      message: 'Localização atualizada com sucesso',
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
