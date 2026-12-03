import { c, EnvDriver, Kfg } from 'kfg'

export const envSchema = {
  PORT: c.port({ minimum: 1, default: 3333 }),
  NODE_ENV: c.enum(['development', 'production', 'test'] as const, { default: 'development' }),
  CORS_ORIGIN: c.string({ minLength: 1, default: '*' }),
  RATE_LIMIT_MAX: c.number({ minimum: 1, maximum: 100_000, multipleOf: 1, default: 120 }),
  RATE_LIMIT_WINDOW_MS: c.number({ minimum: 1000, maximum: 3_600_000, multipleOf: 1, default: 60_000 }),

  POSTGRES_HOST: c.string({ minLength: 1, default: '127.0.0.1' }),
  POSTGRES_PORT: c.port({ minimum: 1, default: 5432 }),
  POSTGRES_DB: c.string({ minLength: 1, default: 'cerrado' }),
  POSTGRES_USER: c.string({ minLength: 1, default: 'observatorio' }),
  POSTGRES_PASSWORD: c.string({ minLength: 1, default: 'observatorio-dev-secret' }),
  POSTGRES_SCHEMA: c.string({ minLength: 1, default: 'observatorio' }),
  TYPEORM_LOGGING: c.boolean({ default: false }),

  S3_ENDPOINT: c.url({ default: 'http://127.0.0.1:9100' }),
  S3_PUBLIC_ENDPOINT: c.optional(c.url()),
  S3_REGION: c.string({ minLength: 1, default: 'us-east-1' }),
  S3_BUCKET: c.string({ minLength: 1, default: 'observatorio-uploads' }),
  S3_ACCESS_KEY_ID: c.string({ minLength: 1, default: 'observatorio' }),
  S3_SECRET_ACCESS_KEY: c.string({ minLength: 1, default: 'observatorio-dev-secret' }),
  S3_FORCE_PATH_STYLE: c.boolean({ default: true }),
  S3_DOWNLOAD_URL_TTL_SEC: c.number({ minimum: 60, maximum: 3600, multipleOf: 1, default: 300 }),
  CDN_BASE_URL: c.optional(c.url()),
  IMMUTABLE_CACHE_CONTROL: c.string({ minLength: 1, default: 'public, max-age=31536000, immutable' }),
  UPLOAD_MAX_BYTES: c.number({ minimum: 1, maximum: 52_428_800, multipleOf: 1, default: 5_242_880 }),

  PROCESSED_MAX_SIDE: c.number({ minimum: 64, maximum: 8192, multipleOf: 1, default: 1600 }),
  PROCESSED_QUALITY: c.number({ minimum: 1, maximum: 100, multipleOf: 1, default: 85 }),
  THUMBNAIL_WIDTH: c.number({ minimum: 32, maximum: 2048, multipleOf: 1, default: 320 }),
  THUMBNAIL_QUALITY: c.number({ minimum: 1, maximum: 100, multipleOf: 1, default: 78 }),
}

export const config = new Kfg(new EnvDriver(), envSchema)
config.load()

export type Env = typeof config.config
export const env: Env = config.config
export const isProd = env.NODE_ENV === 'production'
export const isTest = env.NODE_ENV === 'test'
