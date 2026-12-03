import { describe, expect, test } from 'bun:test'
import sharp from 'sharp'
import { ImageProcessor } from '@/services/ImageProcessor'
import type { StorageService } from '@/services/StorageService'

const imageProcessor = new ImageProcessor({} as StorageService)

async function createSyntheticJpeg(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 196, g: 120, b: 48 },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer()
}

describe('ImageProcessor.isJpeg', () => {
  test('returns true for real JPEG buffers and minimal JPEG SOI magic header', async () => {
    const jpeg = await createSyntheticJpeg(16, 16)
    expect(imageProcessor.isJpeg(jpeg)).toBe(true)
    expect(imageProcessor.isJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(true)
  })

  test('returns false for PNG, short buffers, empty buffers, and plain text', async () => {
    const png = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 4,
        background: { r: 0, g: 128, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer()

    expect(imageProcessor.isJpeg(png)).toBe(false)
    expect(imageProcessor.isJpeg(Buffer.alloc(0))).toBe(false)
    expect(imageProcessor.isJpeg(Buffer.from([0xff, 0xd8]))).toBe(false)
    expect(imageProcessor.isJpeg(Buffer.from('not a jpeg', 'utf8'))).toBe(false)
  })
})

describe('ImageProcessor.processVariants', () => {
  test('resizes large JPEG to processed (max 1600px) and thumbnail (320px width)', async () => {
    const input = await createSyntheticJpeg(2000, 1000)
    const result = await imageProcessor.processVariants(input)

    expect(imageProcessor.isJpeg(result.processed)).toBe(true)
    expect(imageProcessor.isJpeg(result.thumbnail)).toBe(true)
    expect(result.width).toBe(1600)
    expect(result.height).toBe(800)

    const processedMeta = await sharp(result.processed).metadata()
    expect(processedMeta.format).toBe('jpeg')
    expect(processedMeta.width).toBe(1600)
    expect(processedMeta.height).toBe(800)

    const thumbMeta = await sharp(result.thumbnail).metadata()
    expect(thumbMeta.format).toBe('jpeg')
    expect(thumbMeta.width).toBe(320)
    expect(thumbMeta.height).toBe(160)
  })

  test('does not enlarge small JPEGs beyond their original dimensions', async () => {
    const input = await createSyntheticJpeg(200, 150)
    const result = await imageProcessor.processVariants(input)

    expect(result.width).toBe(200)
    expect(result.height).toBe(150)

    const thumbMeta = await sharp(result.thumbnail).metadata()
    expect(thumbMeta.width).toBe(200)
    expect(thumbMeta.height).toBe(150)
  })

  test('rejects non-JPEG buffers before invoking sharp', async () => {
    await expect(imageProcessor.processVariants(Buffer.from('plain text'))).rejects.toThrow(
      'Invalid JPEG buffer',
    )
  })
})
