import { Method } from '@asterflow/router'
import { RecordId } from '@/middlewares/RecordId'
import MediaRedirect from '@/utils/MediaRedirect'

export default new Method()
  .use(RecordId)
  .handler(({ id, response }) => MediaRedirect.send(id, 'processed', response))
