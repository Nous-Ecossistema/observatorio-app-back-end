import { describe, expect, test } from 'bun:test'
import StorageService from '@/services/StorageService'

describe('StorageService CDN & Presigned URLs', () => {
  test('key builds observation paths with custom extensions', () => {
    const storage = new StorageService()

    expect(storage.key(7, 'original')).toBe('observations/7/original.jpg')
    expect(storage.key(7, 'original', 'png')).toBe('observations/7/original.png')
    expect(storage.key(7, 'original', 'webp')).toBe('observations/7/original.webp')
  })

  test('hashed produces deterministic content-addressed immutable keys', () => {
    const storage = new StorageService()
    const bufA = Buffer.from('jpeg-bytes-a')
    const bufB = Buffer.from('jpeg-bytes-b')

    const keyA1 = storage.hashed(7, 'processed', bufA)
    const keyA2 = storage.hashed(7, 'processed', bufA)
    const keyB = storage.hashed(7, 'processed', bufB)
    const thumb = storage.hashed(7, 'thumbnail', bufA)

    expect(keyA1).toBe(keyA2)
    expect(keyA1).not.toBe(keyB)
    expect(keyA1).toMatch(/^observations\/7\/processed-[a-f0-9]{12}\.jpg$/)
    expect(thumb).toMatch(/^observations\/7\/thumbnail-[a-f0-9]{12}\.jpg$/)
  })

  test('sign generates a SigV4 presigned URL pointing to S3_PUBLIC_ENDPOINT when CDN_BASE_URL is unset', async () => {
    const storage = new StorageService({
      endpoint: 'http://minio:9000',
      publicEndpoint: 'http://127.0.0.1:9100',
      region: 'us-east-1',
      bucket: 'observatorio-uploads',
      accessKeyId: 'observatorio',
      secretAccessKey: 'observatorio-dev-secret',
      forcePathStyle: true,
      downloadUrlTtlSec: 300,
    })

    const result = await storage.sign('observations/1/processed-abc123def456.jpg')
    const parsed = new URL(result.url)

    expect(parsed.origin).toBe('http://127.0.0.1:9100')
    expect(parsed.pathname).toBe('/observatorio-uploads/observations/1/processed-abc123def456.jpg')
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256')
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('300')
    expect(parsed.searchParams.get('X-Amz-Signature')).toBeTruthy()
    expect(result.expiresIn).toBe(300)
    expect(result.cacheControl).toBe('private, max-age=270')
  })

  test('sign returns immutable CDN URL when CDN_BASE_URL is configured', async () => {
    const storage = new StorageService({
      cdnBaseUrl: 'https://cdn.observatorio.org/',
      downloadUrlTtlSec: 300,
    })

    const result = await storage.sign('observations/1/thumbnail-abc123def456.jpg')

    expect(result.url).toBe('https://cdn.observatorio.org/observations/1/thumbnail-abc123def456.jpg')
    expect(result.cacheControl).toBe('public, max-age=31536000, immutable')
  })
})
