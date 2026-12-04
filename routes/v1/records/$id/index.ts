import { Router } from '@asterflow/router'
import { deleteRecord } from './delete'
import { getRecord } from './get'

export default new Router().controller(getRecord, deleteRecord)
