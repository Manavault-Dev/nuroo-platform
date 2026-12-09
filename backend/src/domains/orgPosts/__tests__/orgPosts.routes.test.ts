/**
 * News for parents — authorization and visibility.
 *
 * Uses the REAL membership/child-access checks (rbac) over an in-memory
 * Firestore, because who may publish to whom, and who may read what, is the
 * whole point of this feature.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from './fakeFirestore.js'

const db = new FakeDb()

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))

const mockDispatchToMany = vi.fn().mockResolvedValue(undefined)
vi.mock('../../../modules/notifications/index.js', () => ({
  dispatchToMany: (...args: unknown[]) => mockDispatchToMany(...args),
}))

const T = (min: number) => new Date(Date.UTC(2026, 10, 1, 12, min))

function seedWorld() {
  db.docs.clear()
  const ORG = 'o1'
  db.seed(`organizations/${ORG}`, { name: 'ABC Center' })
  db.seed(`organizations/${ORG}/members/admin1`, { role: 'org_admin', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec1`, { role: 'specialist', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec2`, { role: 'specialist', status: 'active' })
  db.seed('specialists/spec1', { fullName: 'Айгуль Специалист' })

  // children: parent p1..p3 connected, p4 revoked
  db.seed(`organizations/${ORG}/children/c1`, {
    assigned: true,
    parentUserId: 'p1',
    assignedSpecialistId: 'spec1',
  })
  db.seed(`organizations/${ORG}/children/c2`, {
    assigned: true,
    parentUserId: 'p2',
    assignedSpecialistId: 'spec2',
  })
  db.seed(`organizations/${ORG}/children/c3`, {
    assigned: true,
    parentUserId: 'p3',
    assignedSpecialistId: 'spec1',
  })
  db.seed(`organizations/${ORG}/children/c4`, {
    assigned: false,
    parentUserId: 'p4',
    assignedSpecialistId: 'spec1',
  })

  // spec1's group g1 has p1 and p3
  db.seed('specialists/spec1/groups/g1', { orgId: ORG, name: 'Утренняя группа' })
  db.seed('specialists/spec1/groups/g1/parents/p1', { childIds: ['c1'] })
  db.seed('specialists/spec1/groups/g1/parents/p3', { childIds: ['c3'] })
  // a group that belongs to ANOTHER organization
  db.seed('specialists/spec1/groups/gx', { orgId: 'other-org', name: 'Чужая' })
  db.seed('specialists/spec1/groups/gx/parents/p1', { childIds: [] })

  // another organization with its own parent
  db.seed('organizations/o2', { name: 'Other' })
  db.seed('organizations/o2/children/z1', { assigned: true, parentUserId: 'p9' })
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    const uid = request.headers['x-test-uid'] as string | undefined
    if (uid)
      (request as unknown as { user: unknown }).user = { uid, email: `${uid}@x.test`, claims: {} }
  })
  const { orgPostsDomain } = await import('../index.js')
  await app.register(orgPostsDomain)
  await app.ready()
  return app
}

const as = (uid: string) => ({ 'x-test-uid': uid })

describe('news for parents', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    // The posts here are dated November 2026: keep "today" next to them, so they never
    // age into the archive while the tests run.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-02T09:00:00Z'))
    seedWorld()
    mockDispatchToMany.mockClear()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
    vi.useRealTimers()
  })

  const publish = (uid: string, payload: Record<string, unknown>, orgId = 'o1') =>
    app.inject({ method: 'POST', url: `/orgs/${orgId}/posts`, headers: as(uid), payload })

  const feed = (uid: string, query = '', orgId = 'o1') =>
    app.inject({ method: 'GET', url: `/orgs/${orgId}/parent/feed${query}`, headers: as(uid) })

  const orgPost = {
    type: 'announcement',
    title: 'Выходной',
    body: 'В пятницу закрыто',
    audience: { type: 'organization' },
  }
  const groupPost = {
    type: 'activity_update',
    body: 'Лепили из глины',
    audience: { type: 'group', groupId: 'g1' },
  }
  const childPost = {
    type: 'child_update',
    body: 'Адам сегодня молодец',
    audience: { type: 'child', childId: 'c1' },
  }

  // ── who may publish ───────────────────────────────────────────────────────

  describe('publishing', () => {
    it('an admin can post to the whole organization', async () => {
      const res = await publish('admin1', orgPost)
      expect(res.statusCode).toBe(201)
      expect(res.json()).toMatchObject({ audienceType: 'organization', authorRole: 'org_admin' })
    })

    it('a specialist can post to the whole organization', async () => {
      const res = await publish('spec1', orgPost)
      expect(res.statusCode).toBe(201)
      expect(res.json()).toMatchObject({ audienceType: 'organization', authorRole: 'specialist' })
    })

    it('a specialist can post to their own group', async () => {
      const res = await publish('spec1', groupPost)
      expect(res.statusCode).toBe(201)
      expect(res.json().authorName).toBe('Айгуль Специалист')
    })

    it("a specialist can post to a colleague's group, naming its owner", async () => {
      const res = await publish('spec2', {
        ...groupPost,
        audience: { type: 'group', groupId: 'g1', groupOwnerId: 'spec1' },
      })
      expect(res.statusCode).toBe(201)
    })

    it('a group of another organization is not found, whoever owns it', async () => {
      const res = await publish('spec2', {
        ...groupPost,
        audience: { type: 'group', groupId: 'gx', groupOwnerId: 'spec1' },
      })
      expect(res.statusCode).toBe(404)
    })

    it("a specialist's own group id from another organization is rejected", async () => {
      const res = await publish('spec1', {
        ...groupPost,
        audience: { type: 'group', groupId: 'gx' },
      })
      expect(res.statusCode).toBe(404)
    })

    it('an admin can post to any group, naming its owner', async () => {
      const res = await publish('admin1', {
        ...groupPost,
        audience: { type: 'group', groupId: 'g1', groupOwnerId: 'spec1' },
      })
      expect(res.statusCode).toBe(201)
    })

    it('a specialist can write to a child they work with', async () => {
      expect((await publish('spec1', childPost)).statusCode).toBe(201)
    })

    it('a specialist can write about any child on the roster', async () => {
      const res = await publish('spec1', {
        ...childPost,
        audience: { type: 'child', childId: 'c2' },
      })
      expect(res.statusCode).toBe(201)
    })

    it('a child who left the centre, or of another centre, cannot be written about', async () => {
      const left = await publish('spec1', {
        ...childPost,
        audience: { type: 'child', childId: 'c4' },
      })
      expect(left.statusCode).toBe(404)
      const other = await publish('spec1', {
        ...childPost,
        audience: { type: 'child', childId: 'z1' },
      })
      expect(other.statusCode).toBe(404)
    })

    it('a child update must be addressed to a child, and nothing else may be', async () => {
      expect(
        (await publish('admin1', { ...childPost, audience: { type: 'organization' } })).statusCode
      ).toBe(400)
      expect(
        (await publish('admin1', { ...orgPost, audience: { type: 'child', childId: 'c1' } }))
          .statusCode
      ).toBe(400)
    })

    it('someone outside the organization cannot publish at all', async () => {
      expect((await publish('p1', orgPost)).statusCode).toBe(403)
      expect((await publish('admin1', orgPost, 'o2')).statusCode).toBe(403)
    })

    it('staff see exactly who a post was addressed to (parents never do)', async () => {
      const created = (await publish('spec1', groupPost)).json()
      expect(created.audience).toEqual({ type: 'group', groupId: 'g1', groupOwnerId: 'spec1' })

      const list = (
        await app.inject({ method: 'GET', url: '/orgs/o1/posts', headers: as('spec1') })
      ).json()
      expect(list.items[0].audience).toEqual(created.audience)

      const parentItem = (await feed('p1')).json().items[0]
      expect(parentItem.audience).toBeUndefined()
    })

    it('rejects an empty text', async () => {
      expect((await publish('admin1', { ...orgPost, body: '' })).statusCode).toBe(400)
    })
  })

  // ── who may read ──────────────────────────────────────────────────────────

  describe('what a parent sees', () => {
    beforeEach(async () => {
      db.seed('organizations/o1/posts/pOrg', {
        type: 'announcement',
        audience: { type: 'organization' },
        title: 'Всем',
        body: 'org',
        authorId: 'admin1',
        authorName: 'A',
        authorRole: 'org_admin',
        createdAt: T(1),
        updatedAt: T(1),
        deletedAt: null,
      })
      db.seed('organizations/o1/posts/pGroup', {
        type: 'activity_update',
        audience: { type: 'group', groupId: 'g1', groupOwnerId: 'spec1' },
        title: null,
        body: 'group',
        authorId: 'spec1',
        authorName: 'S',
        authorRole: 'specialist',
        createdAt: T(2),
        updatedAt: T(2),
        deletedAt: null,
      })
      db.seed('organizations/o1/posts/pC1', {
        type: 'child_update',
        audience: { type: 'child', childId: 'c1' },
        title: null,
        body: 'about c1',
        authorId: 'spec1',
        authorName: 'S',
        authorRole: 'specialist',
        createdAt: T(3),
        updatedAt: T(3),
        deletedAt: null,
      })
      db.seed('organizations/o1/posts/pC2', {
        type: 'child_update',
        audience: { type: 'child', childId: 'c2' },
        title: null,
        body: 'about c2',
        authorId: 'spec2',
        authorName: 'S2',
        authorRole: 'specialist',
        createdAt: T(4),
        updatedAt: T(4),
        deletedAt: null,
      })
      db.seed('organizations/o1/posts/pOtherGroup', {
        type: 'activity_update',
        audience: { type: 'group', groupId: 'gx', groupOwnerId: 'spec1' },
        title: null,
        body: 'foreign group',
        authorId: 'spec1',
        authorName: 'S',
        authorRole: 'specialist',
        createdAt: T(5),
        updatedAt: T(5),
        deletedAt: null,
      })
    })

    const ids = (res: { json: () => { items: Array<{ id: string }> } }) =>
      res.json().items.map((i) => i.id)

    it('a group member sees organization, group and own-child posts, newest first', async () => {
      const res = await feed('p1')
      expect(res.statusCode).toBe(200)
      expect(ids(res)).toEqual(['pC1', 'pGroup', 'pOrg'])
    })

    it("never sees another family's child post", async () => {
      expect(ids(await feed('p1'))).not.toContain('pC2')
    })

    it('a parent who is not in the group does not see the group post', async () => {
      expect(ids(await feed('p2'))).toEqual(['pC2', 'pOrg'])
    })

    it('a group that belongs to a different organization is never shown, even to a listed member', async () => {
      expect(ids(await feed('p1'))).not.toContain('pOtherGroup')
    })

    it('a parent whose connection was revoked gets nothing', async () => {
      const res = await feed('p4')
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('NOT_CONNECTED')
    })

    it('a parent of another organization cannot read this feed', async () => {
      expect((await feed('p9')).statusCode).toBe(403)
    })

    it('a stranger cannot read it either', async () => {
      expect((await feed('nobody')).statusCode).toBe(403)
    })

    it('an unauthenticated request is refused', async () => {
      const res = await app.inject({ method: 'GET', url: '/orgs/o1/parent/feed' })
      expect(res.statusCode).toBe(401)
    })

    it('opening a post that is not for you answers 404, like a missing one', async () => {
      const notForMe = await app.inject({
        method: 'GET',
        url: '/orgs/o1/parent/feed/pC2',
        headers: as('p1'),
      })
      const missing = await app.inject({
        method: 'GET',
        url: '/orgs/o1/parent/feed/nope',
        headers: as('p1'),
      })
      expect(notForMe.statusCode).toBe(404)
      expect(missing.statusCode).toBe(404)
      expect(notForMe.json()).toEqual(missing.json())
    })

    it('opening your own post works, and is never cached', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/orgs/o1/parent/feed/pC1',
        headers: as('p1'),
      })
      expect(res.statusCode).toBe(200)
      expect(res.headers['cache-control']).toContain('no-store')
    })

    it('a deleted post disappears for parents immediately', async () => {
      const del = await app.inject({
        method: 'DELETE',
        url: '/orgs/o1/posts/pOrg',
        headers: as('admin1'),
      })
      expect(del.statusCode).toBe(200)

      expect(ids(await feed('p1'))).not.toContain('pOrg')
      const one = await app.inject({
        method: 'GET',
        url: '/orgs/o1/parent/feed/pOrg',
        headers: as('p1'),
      })
      expect(one.statusCode).toBe(404)
    })

    it('does not reveal who else received the post', async () => {
      const item = (await feed('p1')).json().items[0]
      expect(Object.keys(item).sort()).toEqual(
        [
          'audienceType',
          'authorName',
          'authorRole',
          'body',
          'createdAt',
          'forChildIds',
          'id',
          'media',
          'mine',
          'archived',
          'pinned',
          'reactions',
          'thread',
          'title',
          'type',
          'updatedAt',
        ].sort()
      )
    })
  })

  // ── a family with several children ────────────────────────────────────────

  describe('one feed for the whole family', () => {
    beforeEach(() => {
      // p1 also has Тимур (c5) here — not in the morning group
      db.seed('organizations/o1/children/c5', { assigned: true, parentUserId: 'p1' })
    })

    it('marks each post with the children it is about', async () => {
      await publish('admin1', orgPost)
      await publish('spec1', groupPost)
      await publish('admin1', { ...childPost, audience: { type: 'child', childId: 'c5' } })

      const items = (await feed('p1')).json().items as Array<{
        audienceType: string
        forChildIds: string[]
      }>
      const byAudience = Object.fromEntries(
        items.map((i) => [i.audienceType, [...i.forChildIds].sort()])
      )
      expect(byAudience).toEqual({
        organization: ['c1', 'c5'],
        group: ['c1'],
        child: ['c5'],
      })
    })

    it('a single post says it too', async () => {
      const created = (await publish('spec1', groupPost)).json()
      const one = await app.inject({
        method: 'GET',
        url: `/orgs/o1/parent/feed/${created.id}`,
        headers: as('p1'),
      })
      expect(one.json().forChildIds).toEqual(['c1'])
    })

    it('a parent with one child still gets just that child', async () => {
      await publish('admin1', orgPost)
      expect((await feed('p2')).json().items[0].forChildIds).toEqual(['c2'])
    })
  })

  describe('pagination', () => {
    it('walks the whole feed page by page without gaps or repeats', async () => {
      for (let i = 1; i <= 7; i++) {
        db.seed(`organizations/o1/posts/n${i}`, {
          type: 'announcement',
          audience: { type: 'organization' },
          title: null,
          body: `n${i}`,
          authorId: 'admin1',
          authorName: 'A',
          authorRole: 'org_admin',
          createdAt: T(i),
          updatedAt: T(i),
          deletedAt: null,
        })
      }
      // noise the parent cannot see sits in between
      db.seed('organizations/o1/posts/hidden', {
        type: 'child_update',
        audience: { type: 'child', childId: 'c2' },
        title: null,
        body: 'x',
        authorId: 'spec2',
        authorName: 'S',
        authorRole: 'specialist',
        createdAt: T(4.5),
        updatedAt: T(4.5),
        deletedAt: null,
      })

      const seen: string[] = []
      let cursor: string | null = null
      for (let page = 0; page < 10; page++) {
        const res = await feed('p1', `?limit=3${cursor ? `&cursor=${cursor}` : ''}`)
        const body = res.json()
        seen.push(...body.items.map((i: { id: string }) => i.id))
        cursor = body.nextCursor
        if (!cursor) break
      }

      expect(seen).toEqual(['n7', 'n6', 'n5', 'n4', 'n3', 'n2', 'n1'])
    })
  })

  // ── editing and deleting ──────────────────────────────────────────────────

  describe('editing and deleting', () => {
    it('the author can edit, and the audience stays the same', async () => {
      const created = (await publish('spec1', groupPost)).json()

      const res = await app.inject({
        method: 'PATCH',
        url: `/orgs/o1/posts/${created.id}`,
        headers: as('spec1'),
        payload: { body: 'Новый текст' },
      })

      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({ body: 'Новый текст', audienceType: 'group' })
    })

    it('the audience cannot be changed by editing', async () => {
      const created = (await publish('spec1', groupPost)).json()
      const res = await app.inject({
        method: 'PATCH',
        url: `/orgs/o1/posts/${created.id}`,
        headers: as('spec1'),
        payload: { audience: { type: 'organization' } },
      })
      expect(res.statusCode).toBe(400)
    })

    it('another specialist cannot edit or delete it, but an admin can', async () => {
      const created = (await publish('spec1', groupPost)).json()
      const patch = (uid: string) =>
        app.inject({
          method: 'PATCH',
          url: `/orgs/o1/posts/${created.id}`,
          headers: as(uid),
          payload: { body: 'x' },
        })
      const del = (uid: string) =>
        app.inject({ method: 'DELETE', url: `/orgs/o1/posts/${created.id}`, headers: as(uid) })

      expect((await patch('spec2')).statusCode).toBe(403)
      expect((await del('spec2')).statusCode).toBe(403)
      expect((await patch('admin1')).statusCode).toBe(200)
      expect((await del('admin1')).statusCode).toBe(200)
      expect((await patch('admin1')).statusCode).toBe(404) // already deleted
    })

    it('a parent cannot edit or delete anything', async () => {
      const created = (await publish('admin1', orgPost)).json()
      const res = await app.inject({
        method: 'DELETE',
        url: `/orgs/o1/posts/${created.id}`,
        headers: as('p1'),
      })
      expect(res.statusCode).toBe(403)
    })

    it('staff lists: every staff member sees all the centre’s news', async () => {
      await publish('admin1', orgPost)
      await publish('spec1', groupPost)
      await publish('spec2', { ...childPost, audience: { type: 'child', childId: 'c2' } })

      const list = async (uid: string) =>
        (await app.inject({ method: 'GET', url: '/orgs/o1/posts', headers: as(uid) })).json().items

      expect(await list('admin1')).toHaveLength(3)
      expect(await list('spec1')).toHaveLength(3)
      expect(await list('spec2')).toHaveLength(3)
      // the page needs to know who wrote each post, to offer edit/pin/delete only to them
      const authors = (await list('spec2')).map((p: { authorId: string }) => p.authorId).sort()
      expect(authors).toEqual(['admin1', 'spec1', 'spec2'])
    })

    it('parents are never told who on the staff wrote a post (no authorId in the family feed)', async () => {
      await publish('admin1', orgPost)
      const res = await app.inject({
        method: 'GET',
        url: '/orgs/o1/parent/feed',
        headers: as('p1'),
      })
      expect(res.statusCode).toBe(200)
      const items = res.json().items
      expect(items.length).toBeGreaterThan(0)
      for (const p of items) expect(p).not.toHaveProperty('authorId')
    })
  })

  // ── archive and pinning ───────────────────────────────────────────────────

  describe('archive and pinning', () => {
    const OLD = new Date('2026-07-01T10:00:00Z') // older than 90 days on 2 Nov
    const seedPost = (id: string, extra: Record<string, unknown> = {}) =>
      db.seed(`organizations/o1/posts/${id}`, {
        type: 'announcement',
        audience: { type: 'organization' },
        title: null,
        body: id,
        authorId: 'admin1',
        authorName: 'A',
        authorRole: 'org_admin',
        createdAt: T(1),
        updatedAt: T(1),
        deletedAt: null,
        ...extra,
      })
    const ids = (res: { json: () => { items: Array<{ id: string }> } }) =>
      res.json().items.map((i) => i.id)
    const staffList = (uid: string, query = '') =>
      app.inject({ method: 'GET', url: `/orgs/o1/posts${query}`, headers: as(uid) })
    const put = (uid: string, id: string, what: 'pin' | 'archive', payload: object) =>
      app.inject({
        method: 'PUT',
        url: `/orgs/o1/posts/${id}/${what}`,
        headers: as(uid),
        payload,
      })

    it('a post older than 90 days leaves the feed for the archive by itself', async () => {
      seedPost('fresh')
      seedPost('old', { createdAt: OLD, updatedAt: OLD })

      expect(ids(await feed('p1'))).toEqual(['fresh'])
      expect(ids(await feed('p1', '?archived=1'))).toEqual(['old'])
      expect(ids(await staffList('admin1'))).toEqual(['fresh'])
      const archived = (await staffList('admin1', '?archived=1')).json().items
      expect(archived.map((i: { id: string }) => i.id)).toEqual(['old'])
      expect(archived[0].archived).toBe(true)
    })

    it('a pinned post heads the feed and never ages into the archive', async () => {
      seedPost('fresh', { createdAt: T(5), updatedAt: T(5) })
      seedPost('old', { createdAt: OLD, updatedAt: OLD, pinned: true, pinnedAt: T(2) })

      const page = (await feed('p1')).json()
      expect(page.items.map((i: { id: string }) => i.id)).toEqual(['old', 'fresh'])
      expect(page.items[0].pinned).toBe(true)
      expect(ids(await feed('p1', '?archived=1'))).toEqual([])
    })

    it('a pinned post comes once, on the first page only', async () => {
      for (let i = 1; i <= 4; i++) seedPost(`n${i}`, { createdAt: T(i), updatedAt: T(i) })
      seedPost('pin', { createdAt: T(0), pinned: true, pinnedAt: T(9) })

      const seen: string[] = []
      let cursor: string | null = null
      for (let page = 0; page < 10; page++) {
        const body = (await feed('p1', `?limit=2${cursor ? `&cursor=${cursor}` : ''}`)).json()
        seen.push(...body.items.map((i: { id: string }) => i.id))
        cursor = body.nextCursor
        if (!cursor) break
      }
      expect(seen).toEqual(['pin', 'n4', 'n3', 'n2', 'n1'])
    })

    it('a parent only sees in the archive what was meant for them', async () => {
      seedPost('mine', {
        createdAt: OLD,
        type: 'child_update',
        audience: { type: 'child', childId: 'c1' },
      })
      seedPost('theirs', {
        createdAt: OLD,
        type: 'child_update',
        audience: { type: 'child', childId: 'c2' },
      })
      expect(ids(await feed('p1', '?archived=1'))).toEqual(['mine'])
      expect((await feed('p4', '?archived=1')).statusCode).toBe(403) // disconnected
    })

    it('the author archives a post by hand and returns it; it keeps its place by date', async () => {
      const created = (await publish('spec1', groupPost)).json()

      expect((await put('spec2', created.id, 'archive', { archived: true })).statusCode).toBe(403)
      expect((await put('p1', created.id, 'archive', { archived: true })).statusCode).toBe(403)

      const res = await put('spec1', created.id, 'archive', { archived: true })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({ archived: true, pinned: false })
      expect(ids(await feed('p1'))).toEqual([])
      expect(ids(await feed('p1', '?archived=1'))).toEqual([created.id])

      const back = await put('spec1', created.id, 'archive', { archived: false })
      expect(back.json()).toMatchObject({ archived: false, pinned: false })
      expect(ids(await feed('p1'))).toEqual([created.id])
    })

    it('an old post returned from the archive comes back pinned (it would age out again)', async () => {
      seedPost('old', { createdAt: OLD, updatedAt: OLD })
      const res = await put('admin1', 'old', 'archive', { archived: false })
      expect(res.json()).toMatchObject({ archived: false, pinned: true })
      expect(ids(await feed('p1'))).toEqual(['old'])
    })

    it('archiving a pinned post unpins it; pinning an archived post brings it back', async () => {
      seedPost('p', { pinned: true, pinnedAt: T(3) })
      expect((await put('admin1', 'p', 'archive', { archived: true })).json()).toMatchObject({
        archived: true,
        pinned: false,
      })
      expect((await put('admin1', 'p', 'pin', { pinned: true })).json()).toMatchObject({
        archived: false,
        pinned: true,
      })
    })

    it('unpinning an old post sends it to the archive', async () => {
      seedPost('old', { createdAt: OLD, pinned: true, pinnedAt: T(1) })
      const res = await put('admin1', 'old', 'pin', { pinned: false })
      expect(res.json()).toMatchObject({ pinned: false, archived: true })
    })

    it('at most 5 posts can be pinned at once', async () => {
      for (let i = 1; i <= 5; i++) seedPost(`pin${i}`, { pinned: true, pinnedAt: T(i) })
      seedPost('sixth')
      seedPost('gone', { pinned: true, pinnedAt: T(1), deletedAt: T(2) }) // deleted: not counted

      const res = await put('admin1', 'sixth', 'pin', { pinned: true })
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('PIN_LIMIT')
      // re-pinning one already pinned is fine
      expect((await put('admin1', 'pin3', 'pin', { pinned: true })).statusCode).toBe(200)
    })

    it('the archive is never an empty first page, however much was published lately', async () => {
      // more recent posts than one request reads: the archive must not start among them
      for (let i = 1; i <= 700; i++) seedPost(`n${i}`, { createdAt: T(i), updatedAt: T(i) })
      seedPost('early', { createdAt: T(800), archivedAt: T(900) })
      seedPost('old', { createdAt: OLD, updatedAt: OLD })
      seedPost('older', { createdAt: new Date('2026-06-01T10:00:00Z') })

      const first = (await feed('p1', '?archived=1&limit=2')).json()
      expect(first.items.map((i: { id: string }) => i.id)).toEqual(['early', 'old', 'older'])
      expect(ids(await staffList('admin1', '?archived=1'))).toEqual(['early', 'old', 'older'])
    })

    it('a deleted post is in neither the feed nor the archive', async () => {
      seedPost('del', { createdAt: OLD, deletedAt: T(1) })
      expect(ids(await staffList('admin1', '?archived=1'))).toEqual([])
      expect((await put('admin1', 'del', 'pin', { pinned: true })).statusCode).toBe(404)
    })
  })

  // ── notifications ─────────────────────────────────────────────────────────

  describe('notifications', () => {
    const flush = () => new Promise((r) => setTimeout(r, 20))

    it('an organization post notifies every connected parent, not revoked ones or the author', async () => {
      await publish('admin1', orgPost)
      await flush()

      expect(mockDispatchToMany).toHaveBeenCalledTimes(1)
      const [recipients] = mockDispatchToMany.mock.calls[0]
      expect([...recipients].sort()).toEqual(['p1', 'p2', 'p3'])
    })

    it("a group post notifies only that group's parents", async () => {
      await publish('spec1', groupPost)
      await flush()
      expect([...mockDispatchToMany.mock.calls[0][0]].sort()).toEqual(['p1', 'p3'])
    })

    it("a child post notifies only that child's parent", async () => {
      await publish('spec1', childPost)
      await flush()
      expect(mockDispatchToMany.mock.calls[0][0]).toEqual(['p1'])
    })

    it('a group member whose child was disconnected is not notified', async () => {
      db.seed('specialists/spec1/groups/g1/parents/p4', { childIds: ['c4'] }) // c4 is revoked
      await publish('spec1', groupPost)
      await flush()
      expect(mockDispatchToMany.mock.calls[0][0]).not.toContain('p4')
    })

    it("the notification never contains the text of the post or the child's name", async () => {
      await publish('spec1', childPost)
      await flush()

      const payload = mockDispatchToMany.mock.calls[0][1]
      const text = JSON.stringify(payload)
      expect(text).not.toContain('Адам')
      expect(text).not.toContain('молодец')
      expect(payload).toMatchObject({
        type: 'org_post_published',
        role: 'parent',
        orgId: 'o1',
        title: 'ABC Center',
      })
    })

    it('carries a deep link to the post and a de-duplication key for this post', async () => {
      const created = (await publish('admin1', orgPost)).json()
      await flush()

      const payload = mockDispatchToMany.mock.calls[0][1]
      expect(payload.metadata.deepLink).toBe(`/organizations/o1/feed/${created.id}`)
      expect(payload.metadata.postId).toBe(created.id)
      expect(payload.metadata.orgId).toBe('o1')
      expect(payload.dedupKey).toBe(`org_post:${created.id}`)
    })

    it('does not send anything when nobody is eligible', async () => {
      db.seed('organizations/o1/children/c1', { assigned: false, parentUserId: 'p1' })
      db.seed('organizations/o1/children/c2', { assigned: false, parentUserId: 'p2' })
      db.seed('organizations/o1/children/c3', { assigned: false, parentUserId: 'p3' })
      await publish('admin1', orgPost)
      await flush()
      expect(mockDispatchToMany).not.toHaveBeenCalled()
    })

    it('a failing notification does not fail the publication', async () => {
      mockDispatchToMany.mockRejectedValueOnce(new Error('push down'))
      const res = await publish('admin1', orgPost)
      await flush()
      expect(res.statusCode).toBe(201)
    })

    it('editing does not notify again', async () => {
      const created = (await publish('admin1', orgPost)).json()
      await flush()
      mockDispatchToMany.mockClear()

      await app.inject({
        method: 'PATCH',
        url: `/orgs/o1/posts/${created.id}`,
        headers: as('admin1'),
        payload: { body: 'v2' },
      })
      await flush()

      expect(mockDispatchToMany).not.toHaveBeenCalled()
    })
  })
})
