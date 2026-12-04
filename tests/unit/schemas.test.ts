import { describe, expect, test } from 'bun:test'
import { updateLocationSchema } from '@/schemas/location'
import { mediaQuerySchema } from '@/schemas/media'
import { createRecordMetadataSchema, listRecordsQuerySchema } from '@/schemas/record'

describe('createRecordMetadataSchema', () => {
  const validBase = {
    description: 'Avistamento de lobo-guará próximo à vereda',
    category: '  FAUNA ',
    date: '2026-05-10T15:00:00-03:00',
  }

  test('parses valid minimal payload and normalizes category and date', () => {
    const result = createRecordMetadataSchema.parse(validBase)

    expect(result.description).toBe('Avistamento de lobo-guará próximo à vereda')
    expect(result.category).toBe('fauna')
    expect(result.date).toBeInstanceOf(Date)
    expect(result.date.toISOString()).toBe('2026-05-10T18:00:00.000Z')
    expect(result.latitude).toBeUndefined()
    expect(result.longitude).toBeUndefined()
  })

  test('accepts valid GPS pair, accuracy bounds, and optional fields', () => {
    const result = createRecordMetadataSchema.parse({
      ...validBase,
      title: 'Lobo-guará',
      location: 'Parque Nacional de Brasília',
      latitude: -15.793889,
      longitude: -47.882778,
      accuracy: 12.5,
    })

    expect(result.title).toBe('Lobo-guará')
    expect(result.location).toBe('Parque Nacional de Brasília')
    expect(result.latitude).toBe(-15.793889)
    expect(result.longitude).toBe(-47.882778)
    expect(result.accuracy).toBe(12.5)

    // Both null is also valid
    const withNullGps = createRecordMetadataSchema.parse({
      ...validBase,
      latitude: null,
      longitude: null,
      accuracy: 0,
    })
    expect(withNullGps.latitude).toBeNull()
    expect(withNullGps.longitude).toBeNull()
    expect(withNullGps.accuracy).toBe(0)

    // Max accuracy boundary
    expect(
      createRecordMetadataSchema.parse({
        ...validBase,
        accuracy: 100_000,
      }).accuracy,
    ).toBe(100_000)
  })

  test('enforces GPS pair constraint when only one coordinate is provided', () => {
    const onlyLat = createRecordMetadataSchema.safeParse({
      ...validBase,
      latitude: -15.8,
    })
    expect(onlyLat.success).toBe(false)
    if (!onlyLat.success) {
      expect(onlyLat.error.issues[0]?.path).toEqual(['longitude'])
    }

    const onlyLon = createRecordMetadataSchema.safeParse({
      ...validBase,
      longitude: -47.9,
    })
    expect(onlyLon.success).toBe(false)
    if (!onlyLon.success) {
      expect(onlyLon.error.issues[0]?.path).toEqual(['latitude'])
    }

    const latWithNullLon = createRecordMetadataSchema.safeParse({
      ...validBase,
      latitude: -15.8,
      longitude: null,
    })
    expect(latWithNullLon.success).toBe(false)
  })

  test('enforces latitude, longitude, and accuracy bounds', () => {
    expect(
      createRecordMetadataSchema.safeParse({ ...validBase, latitude: -90.1, longitude: 0 }).success,
    ).toBe(false)
    expect(
      createRecordMetadataSchema.safeParse({ ...validBase, latitude: 90.1, longitude: 0 }).success,
    ).toBe(false)
    expect(
      createRecordMetadataSchema.safeParse({ ...validBase, latitude: 0, longitude: -180.1 })
        .success,
    ).toBe(false)
    expect(
      createRecordMetadataSchema.safeParse({ ...validBase, latitude: 0, longitude: 180.1 }).success,
    ).toBe(false)
    expect(createRecordMetadataSchema.safeParse({ ...validBase, accuracy: -0.1 }).success).toBe(
      false,
    )
    expect(createRecordMetadataSchema.safeParse({ ...validBase, accuracy: 100_001 }).success).toBe(
      false,
    )
  })

  test('enforces description length (1..5000) and title max (80)', () => {
    expect(createRecordMetadataSchema.safeParse({ ...validBase, description: '   ' }).success).toBe(
      false,
    )
    expect(
      createRecordMetadataSchema.safeParse({ ...validBase, description: 'a'.repeat(5000) }).success,
    ).toBe(true)
    expect(
      createRecordMetadataSchema.safeParse({ ...validBase, description: 'a'.repeat(5001) }).success,
    ).toBe(false)
    expect(
      createRecordMetadataSchema.safeParse({ ...validBase, title: 't'.repeat(81) }).success,
    ).toBe(false)
  })

  test('rejects dates without ISO timezone offset', () => {
    expect(
      createRecordMetadataSchema.safeParse({ ...validBase, date: '2026-05-10T15:00:00' }).success,
    ).toBe(false)
  })
})

describe('updateLocationSchema', () => {
  test('accepts valid location update with expected_revision', () => {
    const parsed = updateLocationSchema.parse({
      location: 'Chapada dos Veadeiros',
      latitude: -14.132,
      longitude: -47.515,
      accuracy: 15,
      expected_revision: 2,
    })

    expect(parsed.expected_revision).toBe(2)
    expect(parsed.latitude).toBe(-14.132)
    expect(parsed.longitude).toBe(-47.515)
  })

  test('enforces expected_revision >= 1 integer and GPS pair / accuracy constraints', () => {
    expect(updateLocationSchema.safeParse({ expected_revision: 0 }).success).toBe(false)
    expect(updateLocationSchema.safeParse({ expected_revision: 1.5 }).success).toBe(false)
    expect(updateLocationSchema.safeParse({}).success).toBe(false)

    expect(
      updateLocationSchema.safeParse({ expected_revision: 1, latitude: -15.8 }).success,
    ).toBe(false)
    expect(
      updateLocationSchema.safeParse({ expected_revision: 1, longitude: -47.9 }).success,
    ).toBe(false)
    expect(
      updateLocationSchema.safeParse({ expected_revision: 1, accuracy: -1 }).success,
    ).toBe(false)
    expect(
      updateLocationSchema.safeParse({ expected_revision: 1, accuracy: 100_001 }).success,
    ).toBe(false)
  })
})

describe('listRecordsQuerySchema', () => {
  test('applies default limit and normalizes empty strings', () => {
    const parsed = listRecordsQuerySchema.parse({
      q: '   ',
      category: '',
      limit: '',
      cursor: '  ',
    })

    expect(parsed).toEqual({
      q: undefined,
      category: undefined,
      limit: 30,
      cursor: undefined,
    })
  })

  test('coerces valid query parameters and enforces limit bounds (1..100)', () => {
    const parsed = listRecordsQuerySchema.parse({
      q: '  lobo ',
      category: ' FLORA ',
      limit: '50',
      cursor: 'abc123',
    })

    expect(parsed).toEqual({
      q: 'lobo',
      category: 'flora',
      limit: 50,
      cursor: 'abc123',
    })

    expect(listRecordsQuerySchema.safeParse({ limit: '0' }).success).toBe(false)
    expect(listRecordsQuerySchema.safeParse({ limit: '101' }).success).toBe(false)
    expect(listRecordsQuerySchema.safeParse({ limit: '10.5' }).success).toBe(false)
  })
})

describe('mediaQuerySchema', () => {
  test('defaults variant to processed when omitted or empty and accepts thumbnail', () => {
    expect(mediaQuerySchema.parse({})).toEqual({ variant: 'processed' })
    expect(mediaQuerySchema.parse({ variant: '' })).toEqual({ variant: 'processed' })
    expect(mediaQuerySchema.parse({ variant: 'processed' })).toEqual({ variant: 'processed' })
    expect(mediaQuerySchema.parse({ variant: 'thumbnail' })).toEqual({ variant: 'thumbnail' })
  })

  test('rejects unknown variants', () => {
    expect(mediaQuerySchema.safeParse({ variant: 'original' }).success).toBe(false)
    expect(mediaQuerySchema.safeParse({ variant: 'invalid' }).success).toBe(false)
  })
})
