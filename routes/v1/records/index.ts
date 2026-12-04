import { Router } from '@asterflow/router'
import { createRecord } from './create'
import { listRecords } from './list'

export default new Router().controller(listRecords, createRecord)
