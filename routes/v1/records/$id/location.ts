import { Method } from '@asterflow/router'
import type { QueryDeepPartialEntity } from 'typeorm'
import Observation from '@/database/entity/Observation.entity'
import { updateLocationSchema } from '@/schemas/location'
import { recordParamsSchema } from '@/schemas/record'

export default new Method()
  .type(Method.PATCH)
  .params(recordParamsSchema)
  .schema(updateLocationSchema)
  .handler(async ({ params: { id }, schema, response }) => {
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
      version: () => '"version" + 1',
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

    const { imageFile, observedAt, metadataRevision, deletedAt: _, ...record } = obs
    const ready = obs.status === 'ready'
    return response.success({
      message: 'Localização atualizada com sucesso',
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
