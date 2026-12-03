import { Middleware } from '@asterflow/router'
import { recordIdSchema } from '@/schemas/record'

export const RecordId = new Middleware({
  name: 'recordId',
  onRun({ request, response, next }) {
    const params = request.url.getParams()
    const rawId = !Array.isArray(params) && 'id' in params ? params.id : undefined
    const parsed = recordIdSchema.safeParse(rawId)

    if (!parsed.success) {
      return response.badRequest({
        error: 'BAD_REQUEST',
        code: 'VALIDATION_FAILED',
        message: 'Invalid record id',
        details: { field: 'id' },
      })
    }

    return next({ id: parsed.data })
  },
})
