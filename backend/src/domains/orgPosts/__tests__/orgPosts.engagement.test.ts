/**
 * Reactions and "seen" on news for parents — who may respond, that the totals
 * stay right, and that only staff ever see who responded.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from './fakeFirestore.js'

const db = new FakeDb()

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
vi.mock('../../../modules/notifications/index.js', () => ({
  dispatchToMany: vi.fn().mockResolvedValue(undefined),
}))

const ORG = 'o1'
const T = (min: number) => new Date(Date.UTC(2026, 10, 1, 12, min))

function seedWorld() {
  db.docs.clear()
  db.seed(`organizations/${ORG}`, { name: 'ABC Center' })
  db.seed(`organizations/${ORG}/members/admin1`, { role: 'org_admin', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec1`, { role: 'specialist', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec2`, { role: 'specialist', status: 'active' })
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
  db.seed(`organizations/${ORG}/children/c4`, { assigned: false, parentUserId: 'p4' })
  db.seed('specialists/spec1/groups/g1', { orgId: ORG, name: 'Утро' })
  db.seed('specialists/spec1/groups/g1/parents/p1', { childIds: ['c1'] })
  db.seed('specialists/spec1/groups/g1/parents/p3', { childIds: ['c3'] })
  db.seed('organizations/o2', { name: 'Other' })
  db.seed('organizations/o2/children/z1', { assigned: true, parentUserId: 'p9' })

  db.seed(`orgParents/${ORG}/parents/p1`, { fullName: 'Мама Адама' })
  db.seed('users/p3', { displayName: 'Папа Бекзата' })

  const base = {
    title: null,
    authorId: 'spec1',
    authorName: 'S',
    authorRole: 'specialist',
    createdAt: T(1),
    updatedAt: T(1),
    deletedAt: null,
    media: [],
  }
  db.seed(`organizations/${ORG}/posts/pOrg`, {
    ...base,
    type: 'announcement',
    audience: { type: 'organization' },
    body: 'org',
    authorId: 'admin1',
    authorRole: 'org_admin',
  })
  db.seed(`organizations/${ORG}/posts/pGroup`, {
    ...base,
    type: 'activity_update',
    audience: { type: 'group', groupId: 'g1', groupOwnerId: 'spec1' },
    body: 'group',
  })
  db.seed(`organizations/${ORG}/posts/pC2`, {
    ...base,
    type: 'child_update',
    audience: { type: 'child', childId: 'c2' },
    body: 'only p2',
    authorId: 'spec2',
  })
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

describe('reactions and seen', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    seedWorld()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const react = (uid: string, type: string, post = 'pOrg', org = ORG) =>
    app.inject({
      method: 'PUT',
      url: `/orgs/${org}/parent/feed/${post}/reaction`,
      headers: as(uid),
      payload: { type },
    })
  const unreact = (uid: string, post = 'pOrg') =>
    app.inject({
      method: 'DELETE',
      url: `/orgs/${ORG}/parent/feed/${post}/reaction`,
      headers: as(uid),
    })
  const seen = (uid: string, postIds: string[]) =>
    app.inject({
      method: 'POST',
      url: `/orgs/${ORG}/parent/feed/seen`,
      headers: as(uid),
      payload: { postIds },
    })
  const feedItem = async (uid: string, id: string) =>
    (await app.inject({ method: 'GET', url: `/orgs/${ORG}/parent/feed`, headers: as(uid) }))
      .json()
      .items.find((i: { id: string }) => i.id === id)
  const postDoc = (id: string) =>
    db.docs.get(`organizations/${ORG}/posts/${id}`) as Record<string, unknown>

  describe('reactions', () => {
    it('a parent can react, and sees their own reaction and the total', async () => {
      const res = await react('p1', 'heart')

      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({ reactions: { heart: 1 }, mine: 'heart' })

      const item = await feedItem('p1', 'pOrg')
      expect(item.reactions).toEqual({ heart: 1 })
      expect(item.mine).toBe('heart')
    })

    it('changing the reaction moves the count instead of adding one', async () => {
      await react('p1', 'heart')
      const res = await react('p1', 'clap')

      expect(res.json().reactions).toEqual({ clap: 1 })
      expect(res.json().mine).toBe('clap')
    })

    it('reacting the same way twice counts once', async () => {
      await react('p1', 'like')
      const res = await react('p1', 'like')
      expect(res.json().reactions).toEqual({ like: 1 })
    })

    it('every parent has at most one reaction, and the totals add up', async () => {
      await react('p1', 'heart')
      await react('p3', 'heart')
      await react('p3', 'clap')
      await react('p1', 'heart')

      expect(postDoc('pOrg').reactionCounts).toEqual({ heart: 1, clap: 1 })
      expect([...db.docs.keys()].filter((k) => k.includes('/reactions/')).length).toBe(2)
    })

    it('taking a reaction back removes it, and removing nothing changes nothing', async () => {
      await react('p1', 'heart')
      const removed = await unreact('p1')
      expect(removed.json()).toMatchObject({ reactions: {}, mine: null })

      const again = await unreact('p1')
      expect(again.statusCode).toBe(200)
      expect(again.json().reactions).toEqual({})
      expect(
        Object.values((postDoc('pOrg').reactionCounts as Record<string, number>) ?? {}).every(
          (n) => n >= 0
        )
      ).toBe(true)
    })

    it('never lets a total go below zero, even if the stored number was off', async () => {
      db.seed(`organizations/${ORG}/posts/pOrg`, {
        ...postDoc('pOrg'),
        reactionCounts: { heart: 0 },
      })
      db.seed(`organizations/${ORG}/posts/pOrg/reactions/p1`, { type: 'heart', at: T(2) })

      const res = await unreact('p1')
      expect(res.json().reactions).toEqual({})
    })

    it('each parent sees only their own reaction as "mine"', async () => {
      await react('p1', 'heart')
      expect((await feedItem('p3', 'pOrg')).mine).toBeNull()
      expect((await feedItem('p3', 'pOrg')).reactions).toEqual({ heart: 1 })
    })

    it('rejects a reaction kind that does not exist', async () => {
      expect((await react('p1', 'angry')).statusCode).toBe(400)
      expect((await react('p1', '')).statusCode).toBe(400)
    })

    it('cannot react to a post that is not for you — and nothing changes', async () => {
      const groupNotMine = await react('p2', 'heart', 'pGroup')
      const otherChild = await react('p1', 'heart', 'pC2')
      const missing = await react('p1', 'heart', 'nope')

      for (const res of [groupNotMine, otherChild, missing]) expect(res.statusCode).toBe(404)
      expect(postDoc('pGroup').reactionCounts).toBeUndefined()
      expect(postDoc('pC2').reactionCounts).toBeUndefined()
    })

    it('a disconnected parent, another organization, staff and a stranger cannot react', async () => {
      expect((await react('p4', 'heart')).statusCode).toBe(403)
      expect((await react('p9', 'heart')).statusCode).toBe(403)
      expect((await react('admin1', 'heart')).statusCode).toBe(403)
      expect((await react('nobody', 'heart')).statusCode).toBe(403)
      const anon = await app.inject({
        method: 'PUT',
        url: `/orgs/${ORG}/parent/feed/pOrg/reaction`,
        payload: { type: 'heart' },
      })
      expect(anon.statusCode).toBe(401)
    })

    it('cannot react to a deleted post', async () => {
      db.seed(`organizations/${ORG}/posts/pOrg`, { ...postDoc('pOrg'), deletedAt: T(5) })
      expect((await react('p1', 'heart')).statusCode).toBe(404)
    })

    it('a private message counts only its own family', async () => {
      await react('p2', 'heart', 'pC2')
      expect((await feedItem('p2', 'pC2')).reactions).toEqual({ heart: 1 })
      expect(await feedItem('p1', 'pC2')).toBeUndefined()
    })
  })

  describe('seen', () => {
    it('counts a family once, however often the app reports it', async () => {
      const first = await seen('p1', ['pOrg', 'pGroup'])
      const again = await seen('p1', ['pOrg', 'pGroup'])

      expect(first.json().recorded).toBe(2)
      expect(again.json().recorded).toBe(0)
      expect(postDoc('pOrg').viewCount).toBe(1)
      expect(postDoc('pGroup').viewCount).toBe(1)
    })

    it('different families add up', async () => {
      await seen('p1', ['pOrg'])
      await seen('p3', ['pOrg'])
      expect(postDoc('pOrg').viewCount).toBe(2)
    })

    it('silently ignores posts that are not for this parent', async () => {
      const res = await seen('p2', ['pGroup', 'pOrg', 'does-not-exist'])

      expect(res.statusCode).toBe(200)
      expect(res.json().recorded).toBe(1) // only pOrg
      expect(postDoc('pGroup').viewCount).toBeUndefined()
    })

    it('asks for at least one and at most 50', async () => {
      expect((await seen('p1', [])).statusCode).toBe(400)
      expect(
        (
          await seen(
            'p1',
            Array.from({ length: 51 }, (_, i) => `p${i}`)
          )
        ).statusCode
      ).toBe(400)
    })

    it('is only for connected parents', async () => {
      expect((await seen('p4', ['pOrg'])).statusCode).toBe(403)
      expect((await seen('p9', ['pOrg'])).statusCode).toBe(403)
      expect((await seen('admin1', ['pOrg'])).statusCode).toBe(403)
    })
  })

  describe('what staff see', () => {
    const engagement = (uid: string, post = 'pOrg') =>
      app.inject({ method: 'GET', url: `/orgs/${ORG}/posts/${post}/engagement`, headers: as(uid) })

    beforeEach(async () => {
      await seen('p1', ['pOrg'])
      await react('p1', 'heart')
      await react('p3', 'clap')
    })

    it('an admin sees who saw it, who did not, and who reacted — by name', async () => {
      const res = await engagement('admin1')

      expect(res.statusCode).toBe(200)
      const body = res.json()
      expect(body.recipients).toBe(3)
      expect(body.seen.map((s: { name: string }) => s.name)).toEqual(['Мама Адама'])
      expect(body.notSeen.map((s: { uid: string }) => s.uid).sort()).toEqual(['p2', 'p3'])
      expect(
        body.reactions.map((r: { name: string; type: string }) => [r.name, r.type]).sort()
      ).toEqual([
        ['Мама Адама', 'heart'],
        ['Папа Бекзата', 'clap'],
      ])
      expect(body.counts).toEqual({ heart: 1, clap: 1 })
    })

    it('a family with no name on file still shows up, without a made-up name', async () => {
      const notSeen = (await engagement('admin1')).json().notSeen
      expect(notSeen.find((n: { uid: string }) => n.uid === 'p2').name).toBe('—')
    })

    it('a specialist sees this only for their own posts', async () => {
      expect((await engagement('spec1', 'pGroup')).statusCode).toBe(200)
      expect((await engagement('spec2', 'pGroup')).statusCode).toBe(403)
      expect((await engagement('spec1', 'pOrg')).statusCode).toBe(403) // written by the admin
    })

    it('parents and strangers never get the list of who responded', async () => {
      expect((await engagement('p1')).statusCode).toBe(403)
      expect((await engagement('nobody')).statusCode).toBe(403)
    })

    it('there is nothing to see for a deleted or missing post', async () => {
      expect((await engagement('admin1', 'nope')).statusCode).toBe(404)
      db.seed(`organizations/${ORG}/posts/pOrg`, { ...postDoc('pOrg'), deletedAt: T(9) })
      expect((await engagement('admin1')).statusCode).toBe(404)
    })

    it("a parent's own view of the feed carries counts, never names", async () => {
      const item = await feedItem('p1', 'pOrg')
      expect(JSON.stringify(item)).not.toMatch(/Мама Адама|Папа Бекзата|viewCount|views|reactors/)
    })

    it('the staff list shows "seen out of sent"', async () => {
      const created = (
        await app.inject({
          method: 'POST',
          url: `/orgs/${ORG}/posts`,
          headers: as('admin1'),
          payload: { type: 'announcement', body: 'Новость', audience: { type: 'organization' } },
        })
      ).json()
      await new Promise((r) => setTimeout(r, 30))
      await seen('p1', [created.id])

      const list = (
        await app.inject({ method: 'GET', url: `/orgs/${ORG}/posts`, headers: as('admin1') })
      ).json()
      const mine = list.items.find((i: { id: string }) => i.id === created.id)
      expect(mine.engagement).toEqual({ seen: 1, recipients: 3 })
    })
  })
})
