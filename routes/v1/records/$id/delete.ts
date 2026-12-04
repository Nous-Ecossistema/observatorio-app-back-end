import { Method } from '@asterflow/router'
import Observation from '@/database/entity/Observation.entity'
import { recordParamsSchema } from '@/schemas/record'

export const deleteRecord = new Method()
  .type(Method.DELETE)
  .params(recordParamsSchema)
  .handler(async ({ params: { id }, response }) => {
    const observation = await Observation.findOneBy({ id })
    if (!observation) {
      return response.notFound({
        error: 'NOT_FOUND',
        code: 'RECORD_NOT_FOUND',
        message: 'Registro não encontrado',
      })
    }

    await observation.softRemove()

    return response.success({
      message: 'Registro removido com sucesso',
      data: { id, deleted: true },
    })
  })
