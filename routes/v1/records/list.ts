import { Method } from '@asterflow/router'
import Observation from '@/database/entity/Observation.entity'
import { listRecordsQuerySchema } from '@/schemas/record'
import { CursorCodec } from '@/utils/CursorCodec'

export const listRecords = new Method()
  .query(listRecordsQuerySchema)
  .handler(async ({ query: { q, category, limit, cursor }, response }) => {
    const decodedCursor = cursor !== undefined ? CursorCodec.decode(cursor) : null
    if (cursor !== undefined && !decodedCursor) {
      return response.badRequest({
        error: 'BAD_REQUEST',
        code: 'INVALID_CURSOR',
        message: 'Cursor de paginação inválido',
      })
    }

    const qb = Observation.createQueryBuilder('obs')
      .leftJoinAndSelect('obs.category', 'category')
      .leftJoinAndSelect('obs.imageFile', 'imageFile')
      .orderBy('obs.createdAt', 'DESC')
      .addOrderBy('obs.id', 'DESC')
      .take(limit + 1)

    if (category) {
      qb.andWhere('category.code = :category', { category })
    }
    if (q) {
      qb.andWhere('unaccent(lower(obs.title)) LIKE unaccent(lower(:q))', { q: `%${q}%` })
    }
    if (decodedCursor) {
      qb.andWhere('(obs.createdAt, obs.id) < (:createdAt, :id)', {
        createdAt: decodedCursor.createdAt,
        id: decodedCursor.id,
      })
    }

    const rows = await qb.getMany()
    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const lastRow = pageRows[pageRows.length - 1]
    const next_cursor =
      hasMore && lastRow
        ? CursorCodec.encode({ createdAt: lastRow.createdAt, id: lastRow.id })
        : null

    return response.success({
      message: 'Registros listados com sucesso',
      data: {
        items: pageRows.map((obs) => {
          const { imageFile, observedAt, metadataRevision, deletedAt: _, ...record } = obs
          const ready = obs.status === 'ready'
          return {
            ...record,
            category: obs.category?.code ?? '',
            date: observedAt.toISOString(),
            image: imageFile?.objectKey ?? '',
            processed_image: ready && imageFile?.processedKey ? `/v1/records/${obs.id}/media?variant=processed` : null,
            thumbnail: ready && imageFile?.thumbnailKey ? `/v1/records/${obs.id}/media?variant=thumbnail` : null,
            metadata_revision: metadataRevision,
            width: imageFile?.width ?? null,
            height: imageFile?.height ?? null,
          }
        }),
        next_cursor,
      },
    })
  })
