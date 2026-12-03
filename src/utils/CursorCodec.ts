import { cursorPayloadSchema } from '@/schemas/cursor'

export interface CursorPayload {
  createdAt: Date
  id: number
}

const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/

export class CursorCodec {
  static encode(payload: { createdAt: Date | string; id: number }): string {
    const createdAt =
      payload.createdAt instanceof Date ? payload.createdAt.toISOString() : payload.createdAt

    const json = JSON.stringify({
      createdAt,
      id: payload.id,
    })

    return Buffer.from(json, 'utf8').toString('base64url')
  }

  static decode(cursor: string): CursorPayload | null {
    if (typeof cursor !== 'string' || cursor.length === 0 || !BASE64URL_REGEX.test(cursor)) {
      return null
    }

    let raw: unknown
    try {
      const decoded = Buffer.from(cursor, 'base64url').toString('utf8')
      raw = JSON.parse(decoded)
    } catch {
      return null
    }

    const parsed = cursorPayloadSchema.safeParse(raw)
    if (!parsed.success) {
      return null
    }

    const createdAt = new Date(parsed.data.createdAt)
    if (Number.isNaN(createdAt.getTime())) {
      return null
    }

    return {
      createdAt,
      id: parsed.data.id,
    }
  }
}
