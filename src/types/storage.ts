export interface StorageConfig {
  endpoint?: string
  publicEndpoint?: string
  cdnBaseUrl?: string
  region?: string
  accessKeyId?: string
  secretAccessKey?: string
  forcePathStyle?: boolean
  bucket?: string
  downloadUrlTtlSec?: number
}

export interface MediaUrl {
  url: string
  expiresIn: number
  expiresAt: string
  cacheControl: string
}
