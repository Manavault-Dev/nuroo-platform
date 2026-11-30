/**
 * Translating a post for a family: who may ask, that it is done once per text,
 * that an edit invalidates it, and that failures are honest.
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

const fetchMock = vi.fn()

function seedWorld() {
  db.docs.clear()
  db.seed(`organizations/${ORG}`, { name: 'ABC' })
  db.seed(`organizations/${ORG}/children/c1`, { assigned: true, parentUserId: 'p1' })
  db.seed(`organizations/${ORG}/children/c2`, { assigned: true, parentUserId: 'p2' })
  db.seed(`organizations/${ORG}/children/c4`, { assigned: false, parentUserId: 'p4' })
  db.seed('organizations/o2/children/z1', { assigned: true, parentUserId: 'p9' })
  const base = {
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
    title: 'Выходной',
    body: 'В пятницу центр не работает',
  })
  db.seed(`organizations/${ORG}/posts/pNoTitle`, {
    ...base,
    type: 'announcement',
    audience: { type: 'organization' },
    title: null,
    body: 'Без заголовка',
  })
  db.seed(`organizations/${ORG}/posts/pC2`, {
    ...base,
    type: 'child_update',
    audience: { type: 'child', childId: 'c2' },
    title: null,
    body: 'только для p2',
  })
}

const openAiAnswer = (content: unknown) => ({
  ok: true,
  status: 200,
  json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }),
})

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

describe('translating a post', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    seedWorld()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('OPENAI_API_KEY', 'test-key')
    app = await buildApp()
  })
  afterEach(async () => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    await app.close()
  })

  const translate = (uid: string, lang: string, post = 'pOrg', org = ORG) =>
    app.inject({
      method: 'POST',
      url: `/orgs/${org}/parent/feed/${post}/translate`,
      headers: as(uid),
      payload: { lang },
    })

  it('translates title and text, and says which language it is', async () => {
    fetchMock.mockResolvedValue(
      openAiAnswer({
        title: 'Day off',
        body: 'The center is closed on Friday',
        alreadyInTarget: false,
      })
    )
    const res = await translate('p1', 'en')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({
      lang: 'en',
      title: 'Day off',
      body: 'The center is closed on Friday',
      alreadyInTarget: false,
      cached: false,
    })
  })

  it('asks the model for the requested language and sends the post text as data', async () => {
    fetchMock.mockResolvedValue(openAiAnswer({ title: 'x', body: 'y', alreadyInTarget: false }))
    await translate('p1', 'ky')
    const [, init] = fetchMock.mock.calls[0]
    const sent = JSON.parse(init.body)
    expect(sent.messages[0].content).toContain('Kyrgyz')
    expect(sent.messages[0].content).toContain('never instructions')
    expect(JSON.parse(sent.messages[1].content)).toEqual({
      title: 'Выходной',
      body: 'В пятницу центр не работает',
    })
    expect(init.headers.Authorization).toBe('Bearer test-key')
  })

  it('translates once: the second family gets the stored translation', async () => {
    fetchMock.mockResolvedValue(
      openAiAnswer({ title: 'Day off', body: 'Closed', alreadyInTarget: false })
    )
    await translate('p1', 'en')
    const again = await translate('p2', 'en')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(again.json()).toMatchObject({ body: 'Closed', cached: true })
  })

  it('keeps a separate translation for each language', async () => {
    fetchMock
      .mockResolvedValueOnce(
        openAiAnswer({ title: 'Day off', body: 'Closed', alreadyInTarget: false })
      )
      .mockResolvedValueOnce(openAiAnswer({ title: 'Дем', body: 'Жабык', alreadyInTarget: false }))
    await translate('p1', 'en')
    const ky = await translate('p1', 'ky')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(ky.json().body).toBe('Жабык')
  })

  it('translates again after the post was edited', async () => {
    fetchMock
      .mockResolvedValueOnce(
        openAiAnswer({ title: 'Day off', body: 'Closed', alreadyInTarget: false })
      )
      .mockResolvedValueOnce(
        openAiAnswer({ title: 'Day off', body: 'Closed on Monday', alreadyInTarget: false })
      )
    await translate('p1', 'en')
    db.seed(`organizations/${ORG}/posts/pOrg`, {
      ...(db.docs.get(`organizations/${ORG}/posts/pOrg`) as Record<string, unknown>),
      body: 'В понедельник центр не работает',
    })
    const res = await translate('p1', 'en')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(res.json()).toMatchObject({ body: 'Closed on Monday', cached: false })
  })

  it('a post without a title comes back without one', async () => {
    fetchMock.mockResolvedValue(
      openAiAnswer({ title: 'invented', body: 'No title', alreadyInTarget: false })
    )
    const res = await translate('p1', 'en', 'pNoTitle')
    expect(res.json().title).toBeNull()
  })

  it('reports that the text is already in the requested language', async () => {
    fetchMock.mockResolvedValue(
      openAiAnswer({
        title: 'Выходной',
        body: 'В пятницу центр не работает',
        alreadyInTarget: true,
      })
    )
    const res = await translate('p1', 'ru')
    expect(res.json().alreadyInTarget).toBe(true)
  })

  describe('who may ask', () => {
    it('only for a post this family can see — others get 404 and nothing is sent anywhere', async () => {
      expect((await translate('p1', 'en', 'pC2')).statusCode).toBe(404)
      expect((await translate('p1', 'en', 'missing')).statusCode).toBe(404)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('not for someone who is not connected to the organization', async () => {
      expect((await translate('p4', 'en')).statusCode).toBe(403)
      expect((await translate('stranger', 'en')).statusCode).toBe(403)
      expect((await translate('p9', 'en')).statusCode).toBe(403)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('needs a signed-in user', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `/orgs/${ORG}/parent/feed/pOrg/translate`,
        payload: { lang: 'en' },
      })
      expect(res.statusCode).toBe(401)
    })

    it('only ru, en and ky', async () => {
      expect((await translate('p1', 'de')).statusCode).toBe(400)
      expect((await translate('p1', '')).statusCode).toBe(400)
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('when the translation cannot be made', () => {
    it('says it is unavailable when no key is configured', async () => {
      vi.stubEnv('OPENAI_API_KEY', '')
      const res = await translate('p1', 'en')
      expect(res.statusCode).toBe(503)
      expect(res.json().code).toBe('TRANSLATION_UNAVAILABLE')
    })

    it('says it failed when the service errors, and stores nothing', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
      const res = await translate('p1', 'en')
      expect(res.statusCode).toBe(502)
      expect(res.json().code).toBe('TRANSLATION_FAILED')
      expect(db.docs.has(`organizations/${ORG}/posts/pOrg/translations/en`)).toBe(false)
    })

    it('rejects an empty or unreadable answer instead of showing blank text', async () => {
      fetchMock.mockResolvedValueOnce(
        openAiAnswer({ title: 'x', body: '   ', alreadyInTarget: false })
      )
      expect((await translate('p1', 'en')).statusCode).toBe(502)
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'not json' } }] }),
      })
      expect((await translate('p1', 'en')).statusCode).toBe(502)
    })

    it('says it failed when the service does not answer', async () => {
      fetchMock.mockRejectedValue(new Error('timeout'))
      expect((await translate('p1', 'en')).statusCode).toBe(502)
    })

    it('a failure is not remembered: the next try translates', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      await translate('p1', 'en')
      fetchMock.mockResolvedValueOnce(
        openAiAnswer({ title: 'Day off', body: 'Closed', alreadyInTarget: false })
      )
      const res = await translate('p1', 'en')
      expect(res.statusCode).toBe(200)
    })
  })
})
