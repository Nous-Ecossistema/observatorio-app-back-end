import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'bun:test'
import { EnvDriver, Kfg } from 'kfg'
import { envSchema } from '@/config/EnvConfig'

function loadEnv(lines: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'obs-kfg-'))
  const file = join(dir, '.env')
  writeFileSync(file, lines.join('\n'))

  const saved: Record<string, string | undefined> = {}
  for (const key of Object.keys(envSchema)) {
    saved[key] = process.env[key]
    delete process.env[key]
  }

  try {
    const instance = new Kfg(new EnvDriver({ path: file, forceExit: false }), envSchema)
    instance.load()
    return instance
  } finally {
    for (const [key, val] of Object.entries(saved)) {
      if (val === undefined) delete process.env[key]
      else process.env[key] = val
    }
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('kfg EnvConfig', () => {
  test('applies defaults when .env is empty', () => {
    const instance = loadEnv()

    expect(instance.get('PORT')).toBe(3333)
    expect(instance.get('NODE_ENV')).toBe('development')
    expect(instance.get('CORS_ORIGIN')).toBe('*')
    expect(instance.get('RATE_LIMIT_MAX')).toBe(120)
    expect(instance.get('RATE_LIMIT_WINDOW_MS')).toBe(60_000)
    expect(instance.get('POSTGRES_PORT')).toBe(5432)
    expect(instance.get('TYPEORM_LOGGING')).toBe(false)
    expect(instance.get('S3_FORCE_PATH_STYLE')).toBe(true)
    expect(instance.get('UPLOAD_MAX_BYTES')).toBe(5_242_880)
    expect(instance.get('PROCESSED_MAX_SIDE')).toBe(1600)
    expect(instance.get('PROCESSED_QUALITY')).toBe(85)
    expect(instance.get('THUMBNAIL_WIDTH')).toBe(320)
    expect(instance.get('THUMBNAIL_QUALITY')).toBe(78)
    expect(instance.get('CDN_BASE_URL')).toBeUndefined()
  })

  test('loads and coerces custom overrides from .env', () => {
    const instance = loadEnv([
      'PORT=8080',
      'NODE_ENV=production',
      'TYPEORM_LOGGING=true',
      'S3_FORCE_PATH_STYLE=false',
      'S3_ENDPOINT=http://minio:9000',
      'CDN_BASE_URL=https://cdn.cerrado.org.br',
      'PROCESSED_MAX_SIDE=2048',
      'THUMBNAIL_QUALITY=70',
    ])

    expect(instance.get('PORT')).toBe(8080)
    expect(instance.get('NODE_ENV')).toBe('production')
    expect(instance.get('TYPEORM_LOGGING')).toBe(true)
    expect(instance.get('S3_FORCE_PATH_STYLE')).toBe(false)
    expect(instance.get('S3_ENDPOINT')).toBe('http://minio:9000')
    expect(instance.get('CDN_BASE_URL')).toBe('https://cdn.cerrado.org.br')
    expect(instance.get('PROCESSED_MAX_SIDE')).toBe(2048)
    expect(instance.get('THUMBNAIL_QUALITY')).toBe(70)
  })

  test('rejects invalid ports, enums, urls, booleans and bounds', () => {
    expect(() => loadEnv(['PORT=0'])).toThrow()
    expect(() => loadEnv(['PORT=65536'])).toThrow()
    expect(() => loadEnv(['PORT=abc'])).toThrow()
    expect(() => loadEnv(['NODE_ENV=staging'])).toThrow()
    expect(() => loadEnv(['S3_ENDPOINT=not-a-url'])).toThrow()
    expect(() => loadEnv(['UPLOAD_MAX_BYTES=0'])).toThrow()
    expect(() => loadEnv(['UPLOAD_MAX_BYTES=52428801'])).toThrow()
    expect(() => loadEnv(['PROCESSED_QUALITY=101'])).toThrow()
  })
})
