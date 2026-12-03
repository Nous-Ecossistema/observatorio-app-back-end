import 'reflect-metadata'
import { AsterFlow } from 'asterflow'
import { adapters } from '@asterflow/adapter'
import { corsPlugin } from '@asterflow/cors'
import { fsRoutingPlugin } from '@asterflow/fs'
import { helmetPlugin } from '@asterflow/helmet'
import { multipartPlugin } from '@asterflow/multipart'
import { openapiPlugin } from '@asterflow/openapi'
import { rateLimitPlugin } from '@asterflow/rate-limit'
import '@/routes.gen'
import { env, isTest } from '@/config/EnvConfig'
import { AppDataSource } from '@/database/datasource'
import DatabaseBootstrap from '@/database/DatabaseBootstrap'
import CategorySeeder from '@/database/seeds/CategorySeeder'

if (!AppDataSource.isInitialized) {
  await DatabaseBootstrap.ensureSchema()
  await AppDataSource.initialize()
}

await CategorySeeder.run()

const app = new AsterFlow({ driver: adapters.node })
  .use(helmetPlugin)
  .use(corsPlugin, {
    origin: env.CORS_ORIGIN,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE'],
  })
  .use(rateLimitPlugin, {
    limit: isTest ? 10_000 : env.RATE_LIMIT_MAX,
    window: env.RATE_LIMIT_WINDOW_MS,
  })
  .use(openapiPlugin, {
    info: {
      title: 'Observatório do Cerrado API',
      version: '0.2.0',
    },
  })
  .use(multipartPlugin, {
    limits: {
      fileSize: env.UPLOAD_MAX_BYTES,
    },
  })
  .use(fsRoutingPlugin)

await app.listen({ port: env.PORT }, (err) => {
  if (err) {
    console.error(err)
    process.exit(1)
  }
  console.log(`Server listening on http://localhost:${env.PORT}`)
})
