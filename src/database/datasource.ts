import { DataSource } from 'typeorm'
import { env } from '@/config/EnvConfig'
import Category from './entity/Category.entity'
import ImageFile from './entity/ImageFile.entity'
import Observation from './entity/Observation.entity'
import { InitSchema1796263702472 } from './migrations/1796263702472-InitSchema'

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: env.POSTGRES_HOST,
  port: env.POSTGRES_PORT,
  username: env.POSTGRES_USER,
  password: env.POSTGRES_PASSWORD,
  database: env.POSTGRES_DB,
  schema: env.POSTGRES_SCHEMA,
  synchronize: false,
  migrationsRun: true,
  logging: env.TYPEORM_LOGGING,
  entities: [Category, Observation, ImageFile],
  migrations: [InitSchema1796263702472],
})
