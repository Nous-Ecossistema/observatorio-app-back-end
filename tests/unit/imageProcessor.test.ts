import { describe, expect, test } from 'bun:test'
import sharp from 'sharp'
import ImageProcessor from '@/services/ImageProcessor'
import StorageService from '@/services/StorageService'

const processor = new ImageProcessor(new StorageService())

function canvas(width: number, height: number, alpha = 1) {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 196, g: 120, b: 48, alpha },
    },
  })
}

describe('ImageProcessor.inspect', () => {
  test('detects JPEG, PNG, WebP, GIF, TIFF and AVIF buffers with metadata', async () => {
    const jpeg = await canvas(40, 20).jpeg().toBuffer()
    const png = await canvas(30, 15, 0.5).png().toBuffer()
    const webp = await canvas(24, 24, 0.7).webp().toBuffer()
    const gif = await canvas(16, 16).gif().toBuffer()
    const tiff = await canvas(20, 10).tiff().toBuffer()
    const avif = await canvas(32, 32).avif().toBuffer()

    expect(await processor.inspect(jpeg)).toEqual({
      format: 'jpeg',
      mime: 'image/jpeg',
      ext: 'jpg',
      width: 40,
      height: 20,
    })
    expect(await processor.inspect(png)).toEqual({
      format: 'png',
      mime: 'image/png',
      ext: 'png',
      width: 30,
      height: 15,
    })
    expect(await processor.inspect(webp)).toEqual({
      format: 'webp',
      mime: 'image/webp',
      ext: 'webp',
      width: 24,
      height: 24,
    })
    expect(await processor.inspect(gif)).toEqual({
      format: 'gif',
      mime: 'image/gif',
      ext: 'gif',
      width: 16,
      height: 16,
    })
    expect(await processor.inspect(tiff)).toEqual({
      format: 'tiff',
      mime: 'image/tiff',
      ext: 'tiff',
      width: 20,
      height: 10,
    })
    expect(await processor.inspect(avif)).toEqual({
      format: 'avif',
      mime: 'image/avif',
      ext: 'avif',
      width: 32,
      height: 32,
    })
  })

  test('rejects SVG, plain text, empty and corrupted buffers', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>')
    expect(await processor.inspect(svg)).toBeNull()
    expect(await processor.inspect(Buffer.alloc(0))).toBeNull()
    expect(await processor.inspect(Buffer.from([0xff, 0xd8]))).toBeNull()
    expect(await processor.inspect(Buffer.from('not an image', 'utf8'))).toBeNull()
  })
})

describe('ImageProcessor.optimize & thumbnail', () => {
  test('resizes large PNG with transparency into optimized JPEG and thumbnail', async () => {
    const input = await canvas(2000, 1000, 0.5).png().toBuffer()

    const main = await processor.optimize(input)
    expect(main.mime).toBe('image/jpeg')
    expect(main.width).toBe(1600)
    expect(main.height).toBe(800)
    expect((await sharp(main.buffer).metadata()).format).toBe('jpeg')

    const thumb = await processor.thumbnail(input)
    expect(thumb.mime).toBe('image/jpeg')
    expect(thumb.width).toBe(320)
    expect(thumb.height).toBe(160)
    expect((await sharp(thumb.buffer).metadata()).format).toBe('jpeg')
  })

  test('does not enlarge small images beyond their original dimensions', async () => {
    const input = await canvas(200, 150).webp().toBuffer()

    const main = await processor.optimize(input)
    const thumb = await processor.thumbnail(input)

    expect(main.width).toBe(200)
    expect(main.height).toBe(150)
    expect(thumb.width).toBe(200)
    expect(thumb.height).toBe(150)
  })
})

describe('ImageProcessor.transform', () => {
  test('transforms WebP and AVIF inputs into processed JPEG and thumbnail in parallel', async () => {
    const webp = await canvas(1800, 900).webp().toBuffer()
    const result = await processor.transform(webp)

    expect(result.width).toBe(1600)
    expect(result.height).toBe(800)
    expect((await processor.inspect(result.processed))?.format).toBe('jpeg')
    expect((await processor.inspect(result.thumbnail))?.format).toBe('jpeg')
  })

  test('rejects invalid or SVG buffers', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>')
    await expect(processor.transform(Buffer.from('plain text'))).rejects.toThrow(
      'Unsupported or invalid image buffer',
    )
    await expect(processor.transform(svg)).rejects.toThrow('Unsupported or invalid image buffer')
  })
})
