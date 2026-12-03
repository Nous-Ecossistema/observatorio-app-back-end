import { Client } from 'pg'
import { env } from '@/config/EnvConfig'

const VALID_SCHEMA_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/

export default class DatabaseBootstrap {
  static async ensureSchema(): Promise<void> {
    const schema = env.POSTGRES_SCHEMA
    if (!VALID_SCHEMA_REGEX.test(schema)) {
      throw new Error(`Invalid PostgreSQL schema name: ${schema}`)
    }

    const client = new Client({
      host: env.POSTGRES_HOST,
      port: env.POSTGRES_PORT,
      user: env.POSTGRES_USER,
      password: env.POSTGRES_PASSWORD,
      database: env.POSTGRES_DB,
    })

    await client.connect()
    try {
      await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`)
    } finally {
      await client.end()
    }
  }
}
