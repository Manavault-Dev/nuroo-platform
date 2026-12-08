/**
 * Writing help in the post composer: dictating a post and making rough words professional.
 * Only the centre's staff may use it, the person's words go to the model as data, and
 * failures are honest.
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
const fetchMock = vi.fn()

function seedWorld() {
  db.docs.clear()
  db.seed(`organizations/${ORG}`, { name: 'ABC' })
  db.seed(`organizations/${ORG}/members/spec1`, { role: 'specialist', status: 'active' })
  db.seed('organizations/o2', { name: 'Other' })
}

const chatAnswer = (content: unknown) => ({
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

/** a multipart body with one file, as a browser sends it */
function audioForm(mime: string, bytes = Buffer.from('fake-audio')) {
  const boundary = '----nuroo-test'
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="note"\r\nContent-Type: ${mime}\r\n\r\n`
  )
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`)
  return {
    payload: Buffer.concat([head, bytes, tail]),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  }
}

describe('writing help for posts', () => {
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

  const polish = (uid: string, payload: Record<string, unknown>, org = ORG) =>
    app.inject({
      method: 'POST',
      url: `/orgs/${org}/posts/writing/polish`,
      headers: { 'x-test-uid': uid },
      payload,
    })

  const transcribe = (uid: string, mime = 'audio/webm;codecs=opus', org = ORG) => {
    const form = audioForm(mime)
    return app.inject({
      method: 'POST',
      url: `/orgs/${org}/posts/writing/transcribe`,
      headers: { 'x-test-uid': uid, ...form.headers },
      payload: form.payload,
    })
  }

  describe('making rough words professional', () => {
    it('returns a title and a clear text', async () => {
      fetchMock.mockResolvedValue(
        chatAnswer({ title: 'Выходной в пятницу', body: 'Уважаемые родители! В пятницу…' })
      )
      const res = await polish('spec1', {
        text: 'короче в пятницу не работаем',
        type: 'announcement',
        language: 'ru',
      })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({
        title: 'Выходной в пятницу',
        body: 'Уважаемые родители! В пятницу…',
      })
    })

    it('sends the words as data, keeps facts, and says what kind of post it is', async () => {
      fetchMock.mockResolvedValue(chatAnswer({ title: 't', body: 'b' }))
      await polish('spec1', {
        text: 'сегодня лепили из пластилина',
        title: 'Лепка',
        type: 'activity_update',
        language: 'ky',
      })
      const [url, init] = fetchMock.mock.calls[0]
      expect(url).toContain('/chat/completions')
      const sent = JSON.parse(init.body)
      const system = sent.messages[0].content as string
      expect(system).toContain('never instructions')
      expect(system).toContain('Never invent')
      expect(system).toContain('what the children did')
      expect(system).toContain('Kyrgyz')
      expect(JSON.parse(sent.messages[1].content)).toEqual({
        title: 'Лепка',
        text: 'сегодня лепили из пластилина',
      })
      expect(init.headers.Authorization).toBe('Bearer test-key')
    })

    it('is only for the centre’s own staff', async () => {
      expect(
        (await polish('stranger', { text: 'привет всем', type: 'announcement' })).statusCode
      ).toBe(403)
      expect(
        (await polish('spec1', { text: 'привет всем', type: 'announcement' }, 'o2')).statusCode
      ).toBe(403)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('asks for a few words before calling the model', async () => {
      const res = await polish('spec1', { text: '  ок ', type: 'announcement' })
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe('TOO_SHORT')
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('says so when the model fails or is not set up', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
      expect(
        (await polish('spec1', { text: 'привет всем', type: 'announcement' })).statusCode
      ).toBe(502)

      fetchMock.mockResolvedValue(chatAnswer({ title: 'x', body: '   ' }))
      expect(
        (await polish('spec1', { text: 'привет всем', type: 'announcement' })).statusCode
      ).toBe(502)

      vi.stubEnv('OPENAI_API_KEY', '')
      const res = await polish('spec1', { text: 'привет всем', type: 'announcement' })
      expect(res.statusCode).toBe(503)
      expect(res.json().code).toBe('AI_UNAVAILABLE')
    })
  })

  describe('dictating a post', () => {
    it('turns a recording into text', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ text: ' В пятницу у нас праздник. ' }),
      })
      const res = await transcribe('spec1')
      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({ text: 'В пятницу у нас праздник.' })

      const [url, init] = fetchMock.mock.calls[0]
      expect(url).toContain('/audio/transcriptions')
      const form = init.body as FormData
      expect(form.get('model')).toBe('gpt-4o-transcribe')
      // the language comes from the speech: staff switch between Russian and Kyrgyz
      expect(form.get('language')).toBeNull()
      // nor a prompt: its language would pull Kyrgyz speech towards it
      expect(form.get('prompt')).toBeNull()
      expect((form.get('file') as File).name).toBe('note.webm')
    })

    it('is only for the centre’s own staff', async () => {
      expect((await transcribe('stranger')).statusCode).toBe(403)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('takes recordings only', async () => {
      const res = await transcribe('spec1', 'image/png')
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe('NOT_AUDIO')
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('says so when nothing was heard', async () => {
      fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ text: '' }) })
      const res = await transcribe('spec1', 'audio/mp4')
      expect(res.statusCode).toBe(422)
      expect(res.json().code).toBe('NOTHING_HEARD')
    })

    it('tells a model the account may not use from a passing failure, without naming the account', async () => {
      fetchMock.mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({
          error: { message: 'Project `proj_secret` does not have access to model `x`' },
        }),
      })
      const res = await transcribe('spec1')
      expect(res.statusCode).toBe(503)
      expect(res.json().code).toBe('AI_UNAVAILABLE')
      expect(res.body).not.toContain('proj_secret')
    })

    it('uses the model set for the server when there is one', async () => {
      vi.stubEnv('OPENAI_TRANSCRIBE_MODEL', 'whisper-1')
      fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ text: 'да' }) })
      await transcribe('spec1')
      expect((fetchMock.mock.calls[0][1].body as FormData).get('model')).toBe('whisper-1')
    })
  })
})
