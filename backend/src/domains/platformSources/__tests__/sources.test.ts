import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'

let isAdmin = true
vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requirePlatformAdmin: vi.fn(
    async (_req: unknown, reply: { code: (n: number) => { send: (b: unknown) => unknown } }) => {
      if (!isAdmin)
        return reply.code(403).send({ error: 'Platform admin access required' }) as never
    }
  ),
}))
vi.mock('../../../config/index.js', () => ({ config: {} }))

import { loadSources } from '../sources.js'
import { clearSourcesCache, platformSourcesRoutes } from '../platformSources.routes.js'
import type { SourcesReport } from '../sources.types.js'

const NOW = new Date('2026-12-09T06:00:00Z')
const RANGE = { from: '2026-12-01', to: '2026-12-08' }

describe('putting the sources together', () => {
  it('says what is missing for each source that is not set up, naming the settings', async () => {
    const report = await loadSources(RANGE, { env: {}, now: NOW })

    expect(report.appStore).toEqual({
      status: 'not_configured',
      missing: [
        'APPSTORE_ISSUER_ID',
        'APPSTORE_KEY_ID',
        'APPSTORE_PRIVATE_KEY',
        'APPSTORE_VENDOR_NUMBER',
      ],
    })
    expect(report.googlePlay).toEqual({
      status: 'not_configured',
      missing: ['PLAY_REPORTS_BUCKET', 'PLAY_PACKAGE_NAME'],
    })
    expect(report.web).toEqual({
      status: 'not_configured',
      missing: ['AMPLITUDE_DASHBOARD_API_KEY', 'AMPLITUDE_DASHBOARD_SECRET_KEY'],
    })
    expect(report.searchConsole).toEqual({
      status: 'not_configured',
      missing: ['SEARCH_CONSOLE_SITE'],
    })
  })

  it('a source that fails does not hide the others, and its own message is shown', async () => {
    const fetcher = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      if (String(url).includes('amplitude')) return new Response('no', { status: 401 })
      return new Response(JSON.stringify({ rows: [{ clicks: 3, impressions: 10, position: 2 }] }), {
        status: 200,
      })
    }) as unknown as typeof fetch

    const report = await loadSources(RANGE, {
      env: {
        AMPLITUDE_DASHBOARD_API_KEY: 'k',
        AMPLITUDE_DASHBOARD_SECRET_KEY: 's',
        SEARCH_CONSOLE_SITE: 'sc-domain:usenuroo.com',
      },
      fetcher,
      googleToken: async () => 'tok',
      now: NOW,
    })

    expect(report.web).toMatchObject({
      status: 'error',
      message: expect.stringMatching(/refused the keys/),
    })
    expect(report.searchConsole).toMatchObject({ status: 'ok', data: { clicks: 3 } })
    expect(report.appStore.status).toBe('not_configured')
  })

  it('keeps the details of an unexpected failure off the page, and in the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fetcher = vi.fn(async () => {
      throw new Error('connect ECONNREFUSED 10.1.2.3:443 secret-token-abc')
    }) as unknown as typeof fetch

    const report = await loadSources(RANGE, {
      env: { AMPLITUDE_DASHBOARD_API_KEY: 'k', AMPLITUDE_DASHBOARD_SECRET_KEY: 's' },
      fetcher,
      now: NOW,
    })

    expect(report.web).toMatchObject({ status: 'error' })
    expect(JSON.stringify(report.web)).not.toMatch(/secret-token|10\.1\.2\.3/)
    expect(String(log.mock.calls[0][0])).toContain('platform_source_failed')
    log.mockRestore()
  })

  it('explains that the server has no Google access when the token cannot be had', async () => {
    const report = await loadSources(RANGE, {
      env: { SEARCH_CONSOLE_SITE: 'sc-domain:usenuroo.com' },
      googleToken: async () => {
        throw new Error('Could not load the default credentials')
      },
      now: NOW,
    })
    expect(report.searchConsole).toMatchObject({
      status: 'error',
      message: expect.stringMatching(/сервисным аккаунтом/),
    })
  })
})

describe('GET /admin/sources', () => {
  const okReport = (marker: string): SourcesReport => ({
    generatedAt: marker,
    range: RANGE,
    appStore: { status: 'ok', data: { from: '', to: '', total: 1, byCountry: [], note: null } },
    googlePlay: { status: 'ok', data: { from: '', to: '', total: 1, byCountry: [], note: null } },
    web: {
      status: 'ok',
      data: { from: '', to: '', visitors: 1, byReferrer: [], byCountry: [], byCampaign: [] },
    },
    searchConsole: {
      status: 'ok',
      data: {
        from: '',
        to: '',
        clicks: 1,
        impressions: 1,
        queries: [],
        countries: [],
        pages: [],
        note: null,
      },
    },
  })
  const notSetUp = (): SourcesReport => ({
    ...okReport('x'),
    web: { status: 'not_configured', missing: ['AMPLITUDE_DASHBOARD_API_KEY'] },
  })

  const load = vi.fn()
  let app: ReturnType<typeof Fastify>
  beforeEach(async () => {
    isAdmin = true
    clearSourcesCache()
    load.mockReset()
    app = Fastify({ logger: false })
    await app.register(platformSourcesRoutes, { env: {}, load })
    await app.ready()
  })
  afterEach(() => app.close())

  const get = (qs = '?from=2026-12-01&to=2026-12-08') =>
    app.inject({ method: 'GET', url: `/admin/sources${qs}` })

  it('refuses anyone who is not a platform admin, without asking any source', async () => {
    isAdmin = false
    expect((await get()).statusCode).toBe(403)
    expect((await app.inject({ method: 'GET', url: '/admin/sources/identity' })).statusCode).toBe(
      403
    )
    expect(load).not.toHaveBeenCalled()
  })

  it('refuses a period that makes no sense', async () => {
    const res = await get('?from=2026-12-09&to=2026-12-01')
    expect(res.statusCode).toBe(400)
    expect(load).not.toHaveBeenCalled()
  })

  it('keeps a complete answer for a while, and asks again when told to refresh', async () => {
    load.mockResolvedValue(okReport('one'))
    await get()
    const second = await get()
    expect(load).toHaveBeenCalledTimes(1)
    expect(second.json().generatedAt).toBe('one')
    expect(second.headers['cache-control']).toBe('no-store')

    load.mockResolvedValue(okReport('two'))
    expect((await get('?from=2026-12-01&to=2026-12-08&refresh=1')).json().generatedAt).toBe('two')
  })

  it('does not keep an answer where something is not set up or failed, so a fix shows at once', async () => {
    load.mockResolvedValue(notSetUp())
    await get()
    await get()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('keeps different periods apart', async () => {
    load.mockResolvedValue(okReport('a'))
    await get('?from=2026-12-01&to=2026-12-08')
    await get('?from=2026-11-01&to=2026-11-30')
    expect(load).toHaveBeenCalledTimes(2)
  })
})
