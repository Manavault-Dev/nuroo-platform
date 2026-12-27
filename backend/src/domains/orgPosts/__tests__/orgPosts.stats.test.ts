/**
 * The numbers over the news feed: counted from the posts, never from a loaded page.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from './fakeFirestore.js'
import { parseMonthStart, summarizePosts } from '../orgPosts.stats.js'

const db = new FakeDb()

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
vi.mock('../../../modules/notifications/index.js', () => ({
  dispatchToMany: vi.fn().mockResolvedValue(undefined),
}))

const NOW = new Date('2026-12-22T09:00:00Z')
const MONTH = new Date('2026-12-01T00:00:00Z')
const day = (iso: string) => new Date(`${iso}T10:00:00Z`)

describe('summarizePosts', () => {
  it('counts the feed in total, this month and by kind', () => {
    const stats = summarizePosts(
      [
        { type: 'announcement', createdAt: day('2026-12-20') },
        { type: 'activity_update', createdAt: day('2026-12-05') },
        { type: 'child_update', createdAt: day('2026-11-20') },
        { type: 'child_update', createdAt: day('2026-11-18') },
      ],
      NOW,
      MONTH
    )
    expect(stats.feed).toEqual({
      total: 4,
      thisMonth: 2,
      byType: { announcement: 1, activity_update: 1, child_update: 2 },
    })
    expect(stats.archive.total).toBe(0)
  })

  it('keeps deleted posts out of every number', () => {
    const stats = summarizePosts(
      [
        { type: 'announcement', createdAt: day('2026-12-20'), deletedAt: day('2026-12-21') },
        { type: 'announcement', createdAt: day('2026-12-20') },
      ],
      NOW,
      MONTH
    )
    expect(stats.feed.total).toBe(1)
    expect(stats.archive.total).toBe(0)
  })

  it('moves archived posts, by hand or by age, to the archive', () => {
    const stats = summarizePosts(
      [
        { type: 'announcement', createdAt: day('2026-12-20'), archivedAt: day('2026-12-21') },
        { type: 'announcement', createdAt: day('2026-06-01') }, // older than 90 days
        { type: 'announcement', createdAt: day('2026-12-10') },
      ],
      NOW,
      MONTH
    )
    expect(stats.archive.total).toBe(2)
    expect(stats.feed.total).toBe(1)
  })

  it('keeps an old pinned post in the feed', () => {
    const stats = summarizePosts(
      [{ type: 'announcement', createdAt: day('2026-06-01'), pinned: true }],
      NOW,
      MONTH
    )
    expect(stats.feed.total).toBe(1)
    expect(stats.feed.thisMonth).toBe(0)
  })

  it('shows a post of an unknown kind as an announcement, like the feed does', () => {
    const stats = summarizePosts([{ type: 'weird', createdAt: day('2026-12-20') }], NOW, MONTH)
    expect(stats.feed.byType.announcement).toBe(1)
  })
})

describe('parseMonthStart', () => {
  it('takes the client month start when it is sensible', () => {
    expect(parseMonthStart('2026-11-30T18:00:00.000Z', NOW).toISOString()).toBe(
      '2026-11-30T18:00:00.000Z'
    )
  })

  it.each([undefined, 'nonsense', '2030-01-01T00:00:00Z', '2020-01-01T00:00:00Z'])(
    'falls back to the first of this month in UTC for %s',
    (raw) => {
      expect(parseMonthStart(raw, NOW).toISOString()).toBe('2026-12-01T00:00:00.000Z')
    }
  )
})

describe('GET /orgs/:orgId/posts/stats', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    db.docs.clear()
    db.seed('organizations/o1', { name: 'ABC' })
    db.seed('organizations/o1/members/admin1', { role: 'org_admin', status: 'active' })
    db.seed('organizations/o1/members/spec1', { role: 'specialist', status: 'active' })
    db.seed('organizations/o1/posts/a', { type: 'announcement', createdAt: day('2026-12-20') })
    db.seed('organizations/o1/posts/b', { type: 'activity_update', createdAt: day('2026-11-20') })
    db.seed('organizations/o1/posts/c', {
      type: 'announcement',
      createdAt: day('2026-12-02'),
      deletedAt: day('2026-12-03'),
    })
    db.seed('organizations/o2/posts/z', { type: 'announcement', createdAt: day('2026-12-02') })

    app = Fastify({ logger: false })
    app.addHook('onRequest', async (request) => {
      const uid = request.headers['x-test-uid'] as string | undefined
      if (uid)
        (request as unknown as { user: unknown }).user = { uid, email: `${uid}@x.test`, claims: {} }
    })
    const { orgPostsDomain } = await import('../index.js')
    await app.register(orgPostsDomain)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
    vi.useRealTimers()
  })

  const get = (uid?: string, orgId = 'o1', query = '') =>
    app.inject({
      method: 'GET',
      url: `/orgs/${orgId}/posts/stats${query}`,
      headers: uid ? { 'x-test-uid': uid } : {},
    })

  it('answers staff with this centre’s numbers only, never cached', async () => {
    const res = await get('spec1')
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.json()).toMatchObject({
      ok: true,
      feed: { total: 2, thisMonth: 1 },
      archive: { total: 0 },
    })
  })

  it('counts from the month start the client sends', async () => {
    const res = await get('admin1', 'o1', '?monthStart=2026-12-21T00:00:00.000Z')
    expect(res.json().feed.thisMonth).toBe(0)
  })

  it('refuses people from outside the centre and anonymous callers', async () => {
    expect((await get('stranger')).statusCode).toBe(403)
    expect((await get()).statusCode).toBe(401)
  })
})
