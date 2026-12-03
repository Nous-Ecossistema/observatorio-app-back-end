import { describe, expect, test } from 'bun:test'
import { CursorCodec } from '@/utils/CursorCodec'

const VALID_ID = 42

describe('CursorCodec', () => {
  test('roundtrips Date payload through CursorCodec.encode and CursorCodec.decode', () => {
    const createdAt = new Date('2026-05-10T14:30:00.123Z')
    const encoded = CursorCodec.encode({ createdAt, id: VALID_ID })

    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)

    const decoded = CursorCodec.decode(encoded)
    expect(decoded).not.toBeNull()
    expect(decoded?.id).toBe(VALID_ID)
    expect(decoded?.createdAt).toBeInstanceOf(Date)
    expect(decoded?.createdAt.toISOString()).toBe('2026-05-10T14:30:00.123Z')
  })

  test('roundtrips ISO datetime string with timezone offset', () => {
    const encoded = CursorCodec.encode({
      createdAt: '2026-05-10T11:30:00-03:00',
      id: VALID_ID,
    })

    const decoded = CursorCodec.decode(encoded)
    expect(decoded).not.toBeNull()
    expect(decoded?.id).toBe(VALID_ID)
    expect(decoded?.createdAt.toISOString()).toBe('2026-05-10T14:30:00.000Z')
  })

  test('returns null for empty or non-base64url cursors', () => {
    expect(CursorCodec.decode('')).toBeNull()
    expect(CursorCodec.decode('invalid+cursor/with=padding')).toBeNull()
    expect(CursorCodec.decode('has spaces')).toBeNull()
    expect(CursorCodec.decode('not-valid-json')).toBeNull()
  })

  test('returns null when decoded JSON has invalid schema or extra fields', () => {
    const toBase64Url = (value: unknown) =>
      Buffer.from(JSON.stringify(value), 'utf8').toString('base64url')

    // Missing id
    expect(CursorCodec.decode(toBase64Url({ createdAt: '2026-05-10T14:30:00.000Z' }))).toBeNull()
    // Missing createdAt
    expect(CursorCodec.decode(toBase64Url({ id: VALID_ID }))).toBeNull()
    // Invalid ID (non-positive / non-integer)
    expect(
      CursorCodec.decode(toBase64Url({ createdAt: '2026-05-10T14:30:00.000Z', id: -1 })),
    ).toBeNull()
    expect(
      CursorCodec.decode(toBase64Url({ createdAt: '2026-05-10T14:30:00.000Z', id: 'not-a-number' })),
    ).toBeNull()
    // Datetime without timezone offset
    expect(
      CursorCodec.decode(toBase64Url({ createdAt: '2026-05-10T14:30:00', id: VALID_ID })),
    ).toBeNull()
    // Non-date string
    expect(CursorCodec.decode(toBase64Url({ createdAt: 'yesterday', id: VALID_ID }))).toBeNull()
    // Extra property rejected by .strict()
    expect(
      CursorCodec.decode(
        toBase64Url({
          createdAt: '2026-05-10T14:30:00.000Z',
          id: VALID_ID,
          extra: true,
        }),
      ),
    ).toBeNull()
    // Non-object JSON
    expect(CursorCodec.decode(toBase64Url(['array']))).toBeNull()
  })
})
