import { describe, expect, test } from 'bun:test'
import { AsterFlow } from 'asterflow'
import { adapters } from '@asterflow/adapter'
import { fsRoutingPlugin } from '@asterflow/fs'
import routes from '@/routes.gen'

const EXPECTED_ROUTES: ReadonlyArray<{ method: string; path: string; samplePathname: string }> = [
  { method: 'get', path: '/v1/stats', samplePathname: '/v1/stats' },
  { method: 'get', path: '/v1/records', samplePathname: '/v1/records' },
  { method: 'post', path: '/v1/records', samplePathname: '/v1/records' },
  { method: 'get', path: '/v1/records/:id', samplePathname: '/v1/records/42' },
  { method: 'delete', path: '/v1/records/:id', samplePathname: '/v1/records/42' },
  { method: 'patch', path: '/v1/records/:id/location', samplePathname: '/v1/records/42/location' },
  {
    method: 'get',
    path: '/v1/records/:id/media/processed',
    samplePathname: '/v1/records/42/media/processed',
  },
  {
    method: 'get',
    path: '/v1/records/:id/media/thumbnail',
    samplePathname: '/v1/records/42/media/thumbnail',
  },
]

describe('AsterFlow 3.0 route registration', () => {
  test('populates globalThis.__ASTERFLOW_ROUTES__ via @asterflow/fs skipping non-default route helper files', () => {
    // 6 manifested modules: stats/index, records/index (list+create), records/$id/index (get+delete),
    // records/$id/location, records/$id/media/processed, records/$id/media/thumbnail
    expect(routes).toHaveLength(6)
    expect(globalThis.__ASTERFLOW_ROUTES__).toBe(routes)
  })

  test('registers all 8 /v1/... endpoints via @asterflow/fs', () => {
    const app = new AsterFlow({ driver: adapters.node }).use(fsRoutingPlugin)
    app.registerRoutes(routes)

    const v1Routes = app.routes().filter((entry) => entry.path.startsWith('/v1/'))
    const registered = v1Routes.flatMap((entry) =>
      entry.methods.map((method) => `${method.toUpperCase()} ${entry.path}`),
    )

    expect(registered).toHaveLength(EXPECTED_ROUTES.length)

    for (const expected of EXPECTED_ROUTES) {
      expect(registered).toContain(`${expected.method.toUpperCase()} ${expected.path}`)
    }
  })

  test('matches every expected HTTP verb and path with route params', () => {
    const app = new AsterFlow({ driver: adapters.node }).use(fsRoutingPlugin)
    app.registerRoutes(routes)

    for (const expected of EXPECTED_ROUTES) {
      const match = app.matchRoute(expected.method, expected.samplePathname)
      expect(match).toBeDefined()
      expect(match?.entry.path).toBe(expected.path)
    }

    const idMatch = app.matchRoute('patch', '/v1/records/42/location')
    expect(idMatch?.params).toEqual({ id: '42' })

    expect(app.matchRoute('put', '/v1/records')).toBeUndefined()
    expect(app.matchRoute('get', '/v1/unknown')).toBeUndefined()
  })
})
