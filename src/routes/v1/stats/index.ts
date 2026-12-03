import { Method } from '@asterflow/router'
import Observation from '@/database/entity/Observation.entity'

interface StatsRow {
  records: string
  pending: string
  failed: string
  categories: string
}

export default new Method().handler(async ({ response }) => {
  const row = await Observation.createQueryBuilder('obs')
    .select('COUNT(*)', 'records')
    .addSelect(`COUNT(*) FILTER (WHERE obs.status IN ('queued', 'processing'))`, 'pending')
    .addSelect(`COUNT(*) FILTER (WHERE obs.status = 'failed')`, 'failed')
    .addSelect('COUNT(DISTINCT obs.categoryId)', 'categories')
    .getRawOne<StatsRow>()

  return response.success({
    message: 'Estatísticas obtidas com sucesso',
    data: {
      records: Number(row?.records ?? 0),
      pending: Number(row?.pending ?? 0),
      failed: Number(row?.failed ?? 0),
      categories: Number(row?.categories ?? 0),
    },
  })
})
