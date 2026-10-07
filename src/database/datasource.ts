import { DataSource } from "typeorm";
import User from "./entity/User.entry";

const isProd = (process.env.NODE_ENV ?? '').toLowerCase() === 'production'

export default new DataSource({
  type: 'sqljs',
  location: process.env.DB_PATH ?? 'db.sqlite',
  autoSave: true,
  synchronize: !isProd,
  logging: process.env.TYPEORM_LOGGING === '1',
  entities: [User],
})
