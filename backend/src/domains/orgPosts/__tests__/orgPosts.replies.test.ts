/**
 * Private replies: one conversation per family per post, visible only to that
 * family, the organization's admins and the post's author.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from './fakeFirestore.js'

const db = new FakeDb()
const dispatch = vi.fn().mockResolvedValue(undefined)

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
vi.mock('../../../modules/notifications/index.js', () => ({
  dispatchToMany: (...args: unknown[]) => dispatch(...args),
}))

const ORG = 'o1'
const T = (min: number) => new Date(Date.UTC(2026, 10, 1, 12, min))

function seedWorld() {
  db.docs.clear()
  dispatch.mockClear()
  db.seed(`organizations/${ORG}`, { name: 'ABC Center' })
  db.seed(`organizations/${ORG}/members/admin1`, { role: 'org_admin', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec1`, { role: 'specialist', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec2`, { role: 'specialist', status: 'active' })
  db.seed(`organizations/${ORG}/children/c1`, { assigned: true, parentUserId: 'p1' })
  db.seed(`organizations/${ORG}/children/c2`, { assigned: true, parentUserId: 'p2' })
  db.seed(`organizations/${ORG}/children/c4`, { assigned: false, parentUserId: 'p4' })
  db.seed('organizations/o2', { name: 'Other' })
  db.seed('organizations/o2/members/spec9', { role: 'specialist', status: 'active' })
  db.seed('organizations/o2/children/z1', { assigned: true, parentUserId: 'p9' })
  db.seed(`orgParents/${ORG}/parents/p1`, { fullName: 'Мама Адама' })
  db.seed('specialists/spec1', { fullName: 'Айгуль' })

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
  })
  // only for the family of c2
  db.seed(`organizations/${ORG}/posts/pC2`, {
    ...base,
    type: 'child_update',
    audience: { type: 'child', childId: 'c2' },
    body: 'only p2',
  })
  db.seed(`organizations/${ORG}/posts/pGone`, {
    ...base,
    type: 'announcement',
    audience: { type: 'organization' },
    body: 'deleted',
    deletedAt: T(5),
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

describe('private replies', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    seedWorld()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const parentWrites = (uid: string, body: string, post = 'pOrg', org = ORG) =>
    app.inject({
      method: 'POST',
      url: `/orgs/${org}/parent/feed/${post}/replies`,
      headers: as(uid),
      payload: { body },
    })
  const parentReads = (uid: string, post = 'pOrg') =>
    app.inject({ method: 'GET', url: `/orgs/${ORG}/parent/feed/${post}/replies`, headers: as(uid) })
  const parentMarksRead = (uid: string, post = 'pOrg') =>
    app.inject({
      method: 'POST',
      url: `/orgs/${ORG}/parent/feed/${post}/replies/read`,
      headers: as(uid),
    })
  const staffAnswers = (uid: string, parent: string, body: string, post = 'pOrg') =>
    app.inject({
      method: 'POST',
      url: `/orgs/${ORG}/posts/${post}/threads/${parent}/messages`,
      headers: as(uid),
      payload: { body },
    })
  const staffThreads = (uid: string, post = 'pOrg') =>
    app.inject({ method: 'GET', url: `/orgs/${ORG}/posts/${post}/threads`, headers: as(uid) })
  const staffThread = (uid: string, parent: string, post = 'pOrg') =>
    app.inject({
      method: 'GET',
      url: `/orgs/${ORG}/posts/${post}/threads/${parent}`,
      headers: as(uid),
    })
  const staffMarksRead = (uid: string, parent: string, post = 'pOrg') =>
    app.inject({
      method: 'POST',
      url: `/orgs/${ORG}/posts/${post}/threads/${parent}/read`,
      headers: as(uid),
    })
  const postDoc = (id: string) =>
    db.docs.get(`organizations/${ORG}/posts/${id}`) as Record<string, unknown>
  const feedItem = async (uid: string, id: string) =>
    (await app.inject({ method: 'GET', url: `/orgs/${ORG}/parent/feed`, headers: as(uid) }))
      .json()
      .items.find((i: { id: string }) => i.id === id)

  describe('a parent writes', () => {
    it('starts a conversation, and the message is stored with the parent’s name', async () => {
      const res = await parentWrites('p1', '  Здравствуйте, можно подробнее?  ')
      expect(res.statusCode).toBe(201)
      expect(res.json()).toMatchObject({
        from: 'parent',
        authorName: 'Мама Адама',
        body: 'Здравствуйте, можно подробнее?',
      })
      const read = await parentReads('p1')
      expect(read.json().messages).toHaveLength(1)
    })

    it('keeps one conversation per family and counts it once on the post', async () => {
      await parentWrites('p1', 'один')
      await parentWrites('p1', 'два')
      await parentWrites('p2', 'другая семья')
      expect(postDoc('pOrg').replyThreads).toBe(2)
      expect(postDoc('pOrg').unreadReplies).toBe(3)
      expect((await parentReads('p1')).json().messages).toHaveLength(2)
    })

    it('rejects empty, blank and too-long messages', async () => {
      expect((await parentWrites('p1', '   ')).statusCode).toBe(400)
      expect((await parentWrites('p1', 'я'.repeat(1001))).statusCode).toBe(400)
      expect((await parentWrites('p1', 'я'.repeat(1000))).statusCode).toBe(201)
    })

    it('cannot write about a post meant for another family — it looks like it does not exist', async () => {
      expect((await parentWrites('p1', 'привет', 'pC2')).statusCode).toBe(404)
      expect((await parentWrites('p2', 'привет', 'pC2')).statusCode).toBe(201)
    })

    it('cannot write on a deleted or missing post', async () => {
      expect((await parentWrites('p1', 'привет', 'pGone')).statusCode).toBe(404)
      expect((await parentWrites('p1', 'привет', 'nope')).statusCode).toBe(404)
    })

    it('cannot write if not connected to the organization (disconnected, stranger, other org)', async () => {
      expect((await parentWrites('p4', 'привет')).statusCode).toBe(403)
      expect((await parentWrites('stranger', 'привет')).statusCode).toBe(403)
      expect((await parentWrites('p9', 'привет')).statusCode).toBe(403)
    })

    it('needs a signed-in user', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `/orgs/${ORG}/parent/feed/pOrg/replies`,
        payload: { body: 'x' },
      })
      expect(res.statusCode).toBe(401)
    })

    it('cannot read another family’s conversation: you only ever get your own', async () => {
      await parentWrites('p1', 'секрет p1')
      const other = await parentReads('p2')
      expect(other.json().messages).toEqual([])
    })
  })

  describe('staff answer', () => {
    beforeEach(async () => {
      await parentWrites('p1', 'вопрос')
    })

    it('the post’s author sees the conversation and can answer', async () => {
      const list = await staffThreads('spec1')
      expect(list.statusCode).toBe(200)
      expect(list.json().threads).toEqual([
        expect.objectContaining({ parentUid: 'p1', name: 'Мама Адама', count: 1, unread: 1 }),
      ])
      const ans = await staffAnswers('spec1', 'p1', 'Конечно!')
      expect(ans.statusCode).toBe(201)
      expect(ans.json()).toMatchObject({ from: 'staff', authorName: 'Айгуль' })
      const thread = await staffThread('spec1', 'p1')
      expect(thread.json().messages.map((m: { from: string }) => m.from)).toEqual([
        'parent',
        'staff',
      ])
    })

    it('an org admin can read and answer too', async () => {
      expect((await staffThread('admin1', 'p1')).statusCode).toBe(200)
      expect((await staffAnswers('admin1', 'p1', 'Здравствуйте')).statusCode).toBe(201)
    })

    it('another specialist of the same organization cannot see or answer', async () => {
      expect((await staffThreads('spec2')).statusCode).toBe(403)
      expect((await staffThread('spec2', 'p1')).statusCode).toBe(403)
      expect((await staffAnswers('spec2', 'p1', 'я тоже')).statusCode).toBe(403)
      expect((await staffMarksRead('spec2', 'p1')).statusCode).toBe(403)
    })

    it('someone from another organization cannot see or answer', async () => {
      expect((await staffThreads('spec9')).statusCode).toBe(403)
      expect((await staffAnswers('spec9', 'p1', 'x')).statusCode).toBe(403)
    })

    it('a parent cannot use the staff endpoints', async () => {
      expect((await staffThreads('p1')).statusCode).toBe(403)
      expect((await staffThread('p1', 'p1')).statusCode).toBe(403)
      expect((await staffAnswers('p1', 'p1', 'сам себе')).statusCode).toBe(403)
    })

    it('staff cannot start a conversation with a family that has not written', async () => {
      const res = await staffAnswers('spec1', 'p2', 'Первое сообщение')
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('THREAD_NOT_FOUND')
      expect(db.docs.has(`organizations/${ORG}/posts/pOrg/threads/p2`)).toBe(false)
    })

    it('a deleted post has no conversations to open', async () => {
      expect((await staffThreads('admin1', 'pGone')).statusCode).toBe(404)
    })

    it('rejects an empty answer', async () => {
      expect((await staffAnswers('spec1', 'p1', '  ')).statusCode).toBe(400)
    })
  })

  describe('unread counters', () => {
    it('staff unread rises with parent messages and clears when staff read', async () => {
      await parentWrites('p1', 'раз')
      await parentWrites('p1', 'два')
      await parentWrites('p2', 'три')
      expect(postDoc('pOrg').unreadReplies).toBe(3)

      await staffMarksRead('spec1', 'p1')
      expect(postDoc('pOrg').unreadReplies).toBe(1)
      const list = (await staffThreads('spec1')).json().threads
      expect(list.find((t: { parentUid: string }) => t.parentUid === 'p1').unread).toBe(0)
      expect(list.find((t: { parentUid: string }) => t.parentUid === 'p2').unread).toBe(1)

      // reading twice does not push the total below the truth
      await staffMarksRead('spec1', 'p1')
      expect(postDoc('pOrg').unreadReplies).toBe(1)
    })

    it('a staff answer is unread for the parent until they read it; staff messages do not add to staff unread', async () => {
      await parentWrites('p1', 'вопрос')
      await staffMarksRead('spec1', 'p1')
      await staffAnswers('spec1', 'p1', 'ответ')
      expect(postDoc('pOrg').unreadReplies).toBe(0)

      expect((await feedItem('p1', 'pOrg')).thread).toEqual({ count: 2, unread: 1 })
      await parentMarksRead('p1')
      expect((await feedItem('p1', 'pOrg')).thread).toEqual({ count: 2, unread: 0 })
    })

    it('a family with no conversation sees an empty thread; others’ messages never leak into it', async () => {
      await parentWrites('p1', 'вопрос')
      expect((await feedItem('p2', 'pOrg')).thread).toEqual({ count: 0, unread: 0 })
    })

    it('the staff post list carries the summary', async () => {
      await parentWrites('p1', 'вопрос')
      await parentWrites('p2', 'и у меня')
      const list = await app.inject({
        method: 'GET',
        url: `/orgs/${ORG}/posts`,
        headers: as('spec1'),
      })
      const item = list.json().items.find((i: { id: string }) => i.id === 'pOrg')
      expect(item.replies).toEqual({ threads: 2, unread: 2 })
    })

    it('marking read when there is no conversation is harmless', async () => {
      expect((await parentMarksRead('p2')).statusCode).toBe(200)
      expect((await staffMarksRead('spec1', 'p2')).statusCode).toBe(200)
    })
  })

  describe('notifications', () => {
    const flush = () => new Promise((r) => setTimeout(r, 0))

    it('a parent’s message notifies the post’s author and admins — not the sender, and never with the text', async () => {
      await parentWrites('p1', 'очень личный вопрос про ребёнка')
      await flush()
      expect(dispatch).toHaveBeenCalledTimes(1)
      const [targets, payload] = dispatch.mock.calls[0]
      expect([...targets].sort()).toEqual(['admin1', 'spec1'])
      expect(payload).toMatchObject({ orgId: ORG, type: 'post_reply', category: 'messages' })
      expect(JSON.stringify(payload)).not.toContain('личный вопрос')
      expect(payload.metadata).toMatchObject({ orgId: ORG, postId: 'pOrg' })
      expect(payload.dedupKey).toMatch(/^post_reply:/)
    })

    it('a staff answer notifies only that parent', async () => {
      await parentWrites('p1', 'вопрос')
      await flush()
      dispatch.mockClear()
      await staffAnswers('spec1', 'p1', 'ответ')
      await flush()
      expect(dispatch).toHaveBeenCalledTimes(1)
      const [targets, payload] = dispatch.mock.calls[0]
      expect(targets).toEqual(['p1'])
      expect(payload).toMatchObject({ role: 'parent', type: 'post_reply' })
      expect(JSON.stringify(payload)).not.toContain('ответ"')
    })

    it('an admin answering their own thread-post does not notify themselves', async () => {
      db.seed(`organizations/${ORG}/posts/pAdmin`, {
        ...(postDoc('pOrg') as Record<string, unknown>),
        authorId: 'admin1',
      })
      await parentWrites('p1', 'вопрос', 'pAdmin')
      await flush()
      const [targets] = dispatch.mock.calls[0]
      expect(targets).toEqual(['admin1'])
    })
  })
})
