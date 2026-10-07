import { AsterFlow } from 'asterflow'
import { adapters } from '@asterflow/adapter'
import { fsRoutingPlugin } from '@asterflow/fs'
import { multipartPlugin } from '@asterflow/multipart'
import routes from './routes.gen'
import authPlugin from './plugins/auth'
import datasource from './database/datasource'
import dotenv from 'dotenv'

dotenv.config()

import { validateEnv } from './helpers/env'

validateEnv()
await datasource.initialize()

export default new AsterFlow({ driver: adapters.bun })
  .use(authPlugin)
  .use(fsRoutingPlugin, { routes })
  .use(multipartPlugin, { limits: { fileSize: 10 * 1024 * 1024 } })
  .listen({ port: 3333 }, (err) => {
    if (err) {
      console.error(err)
      process.exit(1)
    }
    console.log('Server listening on http://localhost:3333')
  })
