import { Middleware } from '@asterflow/router'
import { listRecordsQuerySchema } from '@/schemas/record'

export const ListQuery = new Middleware({
  name: 'listRecordsQuery',
  onRun({ request, response, next }) {
    const parsed = listRecordsQuerySchema.safeParse({
      q: request.getQuery('q'),
      category: request.getQuery('category'),
      limit: request.getQuery('limit'),
      cursor: request.getQuery('cursor'),
    })

    if (!parsed.success) {
      return response.badRequest({
        error: 'BAD_REQUEST',
        code: 'VALIDATION_FAILED',
        message: 'Parâmetros de consulta inválidos',
        details: { issues: parsed.error.issues },
      })
    }

    return next({ query: parsed.data })
  },
})
