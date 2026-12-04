export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'gif' | 'heif' | 'tiff'
export type MediaVariant = 'processed' | 'thumbnail'

export interface ImageInfo {
  format: ImageFormat
  mime: string
  ext: string
  width: number
  height: number
}

export interface ImageVariant {
  buffer: Buffer
  width: number
  height: number
  mime: 'image/jpeg'
}

export interface ProcessedImage {
  processed: Buffer
  thumbnail: Buffer
  width: number
  height: number
}
