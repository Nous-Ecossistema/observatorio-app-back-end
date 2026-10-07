import { DataSource } from "typeorm";
import RefreshToken from "./entity/RefreshToken.entry";
import User from "./entity/User.entry";

// synchronize é comodidade de dev (sql.js, sem migrations ainda): desligado em
// produção. Logs do TypeORM desligados por padrão (vazavam hashes PHC) —
// religar com TYPEORM_LOGGING=1.
const isProd = (process.env.NODE_ENV ?? '').toLowerCase() === 'production'

export default new DataSource({
  type: 'sqljs',
  location: process.env.DB_PATH ?? 'db.sqlite',
  autoSave: true,
  synchronize: !isProd,
  logging: process.env.TYPEORM_LOGGING === '1',
  entities: [User, RefreshToken],
})