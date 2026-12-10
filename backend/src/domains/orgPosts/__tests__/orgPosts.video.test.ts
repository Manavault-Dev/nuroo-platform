/**
 * Videos in news for parents — chunked upload, publishing, and who may watch.
 *
 * The real routes and access checks over an in-memory Firestore and storage bucket
 * that can join objects and read byte ranges like the real one.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { Readable } from 'node:stream'
import sharp from 'sharp'
import { FakeDb } from './fakeFirestore.js'
import {
  VIDEO_CHUNK_BYTES,
  MAX_DECLARED_LENGTH_BYTES,
  canDeclareLength,
  looksLikeMp4OrMov,
  parseRange,
  totalChunksFor,
} from '../orgPosts.video.js'
import { clearParentChildIdsCache } from '../orgPosts.service.js'

const db = new FakeDb()
const files = new Map<string, Buffer>()
const meta = new Map<string, Record<string, unknown>>()

const bucket = {
  file: (path: string) => ({
    name: path,
    save: async (data: Buffer) => void files.set(path, Buffer.from(data)),
    exists: async () => [files.has(path)],
    createReadStream: (opts?: { start?: number; end?: number }) => {
      if (!files.has(path))
        return new Readable({
          read() {
            this.destroy(Object.assign(new Error('No such object'), { code: 404 }))
          },
        })
      const data = files.get(path)!
      return Readable.from([
        opts ? data.subarray(opts.start ?? 0, (opts.end ?? data.length - 1) + 1) : data,
      ])
    },
    delete: async () => void files.delete(path),
    setMetadata: async (m: Record<string, unknown>) => void meta.set(path, m),
    getMetadata: async () => [{ size: String(files.get(path)?.length ?? 0), ...meta.get(path) }],
  }),
  combine: async (sources: Array<{ name: string }>, destination: { name: string }) => {
    files.set(destination.name, Buffer.concat(sources.map((s) => files.get(s.name)!)))
  },
}

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => db,
  getStorageBucket: async () => bucket,
}))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
vi.mock('../../../modules/notifications/index.js', () => ({
  dispatchToMany: vi.fn().mockResolvedValue(undefined),
}))

const ORG = 'o1'

function seedWorld() {
  db.docs.clear()
  files.clear()
  meta.clear()
  clearParentChildIdsCache()
  db.seed(`organizations/${ORG}`, { name: 'ABC Center' })
  db.seed(`organizations/${ORG}/members/admin1`, { role: 'org_admin', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec1`, { role: 'specialist', status: 'active' })
  db.seed(`organizations/${ORG}/children/c1`, {
    assigned: true,
    parentUserId: 'p1',
    firstName: 'Адам',
  })
  db.seed('organizations/o2', { name: 'Other' })
  db.seed('organizations/o2/members/admin2', { role: 'org_admin', status: 'active' })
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

/** The start of a real MP4: a box of size 24 whose type is "ftyp". */
const mp4 = (bytes: number) =>
  Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from('ftypisom'),
    Buffer.alloc(Math.max(0, bytes - 12), 7),
  ])

const poster = () =>
  sharp({ create: { width: 640, height: 360, channels: 3, background: '#246' } })
    .jpeg()
    .toBuffer()

function posterBody(file: Buffer) {
  const boundary = `----test${Math.random().toString(16).slice(2)}`
  const head = `--${boundary}\r\nContent-Disposition: form-data; name="poster"; filename="p.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`
  return {
    payload: Buffer.concat([Buffer.from(head), file, Buffer.from(`\r\n--${boundary}--\r\n`)]),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  }
}

describe('rules', () => {
  it('recognizes MP4 and MOV by their first box, not by name', () => {
    expect(looksLikeMp4OrMov(mp4(64))).toBe(true)
    expect(looksLikeMp4OrMov(Buffer.from('GIF89a......'))).toBe(false)
    expect(looksLikeMp4OrMov(Buffer.from('<svg xmlns="http://www.w3.org"'))).toBe(false)
    expect(looksLikeMp4OrMov(Buffer.alloc(4))).toBe(false)
  })

  it('splits a video into full chunks and a last short one', () => {
    expect(totalChunksFor(1)).toBe(1)
    expect(totalChunksFor(VIDEO_CHUNK_BYTES)).toBe(1)
    expect(totalChunksFor(VIDEO_CHUNK_BYTES + 1)).toBe(2)
  })

  it('reads the byte ranges players ask for', () => {
    expect(parseRange(undefined, 1000)).toBeNull()
    expect(parseRange('bytes=0-', 1000)).toEqual({ start: 0, end: 999 })
    expect(parseRange('bytes=100-199', 1000)).toEqual({ start: 100, end: 199 })
    expect(parseRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseRange('bytes=1000-', 1000)).toBe('unsatisfiable')
    expect(parseRange('bytes=500-100', 1000)).toBe('unsatisfiable')
    expect(parseRange('bytes=-0', 1000)).toBe('unsatisfiable')
    expect(parseRange('garbage', 1000)).toBeNull()
    expect(parseRange('bytes=-', 1000)).toBeNull()
  })

  it('never cuts a range short: a player gets exactly what it asked for', () => {
    // iPhone's player treats a shorter answer as an error and never starts the video
    const big = 120 * 1024 * 1024
    expect(parseRange('bytes=0-', big)).toEqual({ start: 0, end: big - 1 })
    expect(parseRange('bytes=1000-', big)).toEqual({ start: 1000, end: big - 1 })
    expect(parseRange('bytes=0-27205407', 27205408)).toEqual({ start: 0, end: 27205407 })
    expect(MAX_DECLARED_LENGTH_BYTES).toBeLessThan(32 * 1024 * 1024)
  })

  it('declares a length only where Cloud Run lets it through', () => {
    expect(canDeclareLength(27_205_408)).toBe(true) // a 64 s phone video: must be sent whole
    expect(canDeclareLength(MAX_DECLARED_LENGTH_BYTES)).toBe(true)
    expect(canDeclareLength(MAX_DECLARED_LENGTH_BYTES + 1)).toBe(false)
    expect(canDeclareLength(120 * 1024 * 1024)).toBe(false) // streamed instead
  })
})

describe('videos in news for parents', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    seedWorld()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const start = (uid: string, body: Record<string, unknown>, orgId = ORG) =>
    app.inject({
      method: 'POST',
      url: `/orgs/${orgId}/posts/video`,
      headers: as(uid),
      payload: body,
    })
  const chunk = (
    uid: string,
    uploadId: string,
    index: number | string,
    data: Buffer,
    orgId = ORG
  ) =>
    app.inject({
      method: 'POST',
      url: `/orgs/${orgId}/posts/video/${uploadId}/chunks/${index}`,
      headers: { ...as(uid), 'content-type': 'application/octet-stream' },
      payload: data,
    })
  const finish = async (uid: string, uploadId: string, withPoster = true, orgId = ORG) => {
    if (!withPoster)
      return app.inject({
        method: 'POST',
        url: `/orgs/${orgId}/posts/video/${uploadId}/finish`,
        headers: as(uid),
      })
    const { payload, headers } = posterBody(await poster())
    return app.inject({
      method: 'POST',
      url: `/orgs/${orgId}/posts/video/${uploadId}/finish`,
      headers: { ...as(uid), ...headers },
      payload,
    })
  }

  /** A whole upload; returns the media id. */
  async function uploadVideo(uid = 'admin1', data = mp4(5000), withPoster = true) {
    const started = await start(uid, {
      size: data.length,
      mime: 'video/mp4',
      width: 1280,
      height: 720,
      duration: 12.5,
    })
    expect(started.statusCode).toBe(201)
    const { uploadId, chunkSize, totalChunks } = started.json()
    for (let i = 0; i < totalChunks; i++) {
      const part = data.subarray(i * chunkSize, (i + 1) * chunkSize)
      expect((await chunk(uid, uploadId, i, part)).statusCode).toBe(200)
    }
    const done = await finish(uid, uploadId, withPoster)
    expect(done.statusCode).toBe(201)
    return done.json().mediaId as string
  }

  const publish = (uid: string, mediaIds: string[], extra: Record<string, unknown> = {}) =>
    app.inject({
      method: 'POST',
      url: `/orgs/${ORG}/posts`,
      headers: as(uid),
      payload: {
        type: 'activity_update',
        body: 'Смотрите видео',
        audience: { type: 'organization' },
        mediaIds,
        ...extra,
      },
    })

  describe('uploading', () => {
    it('joins the parts into one private file and removes the temporary ones', async () => {
      const data = mp4(VIDEO_CHUNK_BYTES + 100)
      const mediaId = await uploadVideo('spec1', data)

      expect(files.get(`orgs/${ORG}/posts/${mediaId}/video`)?.equals(data)).toBe(true)
      expect([...files.keys()].some((k) => k.includes('/uploads/'))).toBe(false)
      expect(db.docs.get(`organizations/${ORG}/postMedia/${mediaId}`)).toMatchObject({
        kind: 'video',
        uploadedBy: 'spec1',
        postId: null,
        mime: 'video/mp4',
        bytes: data.length,
        duration: 12.5,
        hasPoster: true,
      })
    })

    it('keeps the poster photo like any other photo (cleaned, small version too)', async () => {
      const mediaId = await uploadVideo()

      expect(files.has(`orgs/${ORG}/posts/${mediaId}/thumb.jpg`)).toBe(true)
      expect(files.has(`orgs/${ORG}/posts/${mediaId}/full.jpg`)).toBe(true)
    })

    it('the poster is optional', async () => {
      const mediaId = await uploadVideo('spec1', mp4(3000), false)

      expect(db.docs.get(`organizations/${ORG}/postMedia/${mediaId}`)?.hasPoster).toBe(false)
      expect(files.has(`orgs/${ORG}/posts/${mediaId}/thumb.jpg`)).toBe(false)
    })

    it('refuses other formats and oversized or overlong videos before any byte is sent', async () => {
      const bad = await start('spec1', { size: 1000, mime: 'video/webm' })
      expect(bad.statusCode).toBe(400)
      expect(bad.json().code).toBe('UNSUPPORTED_VIDEO')

      const big = await start('spec1', { size: 300 * 1024 * 1024, mime: 'video/mp4' })
      expect(big.statusCode).toBe(413)

      const long = await start('spec1', { size: 1000, mime: 'video/mp4', duration: 3 * 3600 })
      expect(long.statusCode).toBe(413)
      expect(long.json().code).toBe('TOO_LONG')
    })

    it('rejects a file that is not really an MP4 or MOV, and leaves nothing behind', async () => {
      const fake = Buffer.concat([
        Buffer.from('<html><script>alert(1)</script>'),
        Buffer.alloc(900),
      ])
      const started = await start('spec1', { size: fake.length, mime: 'video/mp4' })
      const { uploadId } = started.json()
      await chunk('spec1', uploadId, 0, fake)

      const done = await finish('spec1', uploadId, false)

      expect(done.statusCode).toBe(400)
      expect(done.json().code).toBe('UNSUPPORTED_VIDEO')
      expect(files.size).toBe(0)
    })

    it('queues a heavy phone original to be shrunk, and leaves a light video alone', async () => {
      const light = await uploadVideo('spec1', mp4(5000), false)
      expect(db.docs.has(`videoJobs/${ORG}__${light}`)).toBe(false)

      // 8 MB in 12.5 s is about 5.1 Mbit/s: above the line
      const heavy = await uploadVideo('spec1', mp4(8_000_000), false)
      expect(db.docs.get(`videoJobs/${ORG}__${heavy}`)).toMatchObject({
        orgId: ORG,
        mediaId: heavy,
        status: 'queued',
        attempts: 0,
      })
    })

    it('rejects parts of the wrong size or number, and a finish with a part missing', async () => {
      const data = mp4(VIDEO_CHUNK_BYTES + 100)
      const { uploadId } = (await start('spec1', { size: data.length, mime: 'video/mp4' })).json()

      expect((await chunk('spec1', uploadId, 0, mp4(50))).statusCode).toBe(400) // too short
      expect((await chunk('spec1', uploadId, 7, mp4(100))).statusCode).toBe(400) // no such part
      expect((await chunk('spec1', uploadId, 'x', mp4(100))).statusCode).toBe(400)
      expect(
        (await chunk('spec1', uploadId, 0, data.subarray(0, VIDEO_CHUNK_BYTES))).statusCode
      ).toBe(200)

      const early = await finish('spec1', uploadId, false) // part 1 never came
      expect(early.statusCode).toBe(400)
    })

    it('can retry a part, and cannot finish twice', async () => {
      const data = mp4(2000)
      const { uploadId } = (await start('spec1', { size: data.length, mime: 'video/mp4' })).json()
      await chunk('spec1', uploadId, 0, data)
      expect((await chunk('spec1', uploadId, 0, data)).statusCode).toBe(200)

      expect((await finish('spec1', uploadId, false)).statusCode).toBe(201)
      expect((await finish('spec1', uploadId, false)).statusCode).toBe(409)
    })

    it('belongs to the person who started it, and to their organization', async () => {
      const data = mp4(2000)
      const { uploadId } = (await start('spec1', { size: data.length, mime: 'video/mp4' })).json()

      expect((await chunk('admin1', uploadId, 0, data)).statusCode).toBe(404) // someone else's
      expect((await finish('admin1', uploadId, false)).statusCode).toBe(404)
      expect((await chunk('admin2', uploadId, 0, data, 'o2')).statusCode).toBe(404) // other org
      expect((await start('stranger', { size: 10, mime: 'video/mp4' })).statusCode).toBe(403)
    })

    it('lets the uploader cancel, which removes what was stored', async () => {
      const data = mp4(2000)
      const { uploadId } = (await start('spec1', { size: data.length, mime: 'video/mp4' })).json()
      await chunk('spec1', uploadId, 0, data)

      const res = await app.inject({
        method: 'DELETE',
        url: `/orgs/${ORG}/posts/video/${uploadId}`,
        headers: as('spec1'),
      })

      expect(res.statusCode).toBe(204)
      expect(files.size).toBe(0)
    })
  })

  describe('publishing', () => {
    it('attaches the video to the post, with what a player needs to know', async () => {
      const mediaId = await uploadVideo()

      const res = await publish('admin1', [mediaId])

      expect(res.statusCode).toBe(201)
      expect(res.json().media).toEqual([
        {
          id: mediaId,
          kind: 'video',
          width: 1280,
          height: 720,
          duration: 12.5,
          bytes: 5000,
          mime: 'video/mp4',
          hasPoster: true,
        },
      ])
    })

    it('goes out with no separate photo consent on the children', async () => {
      db.seed(`organizations/${ORG}/children/c2`, {
        assigned: true,
        parentUserId: 'p2',
        firstName: 'Алина',
      })
      const res = await publish('admin1', [await uploadVideo()])
      expect(res.statusCode).toBe(201)
    })

    it('allows a few videos per post, not more', async () => {
      const ids = []
      for (let i = 0; i < 4; i++) ids.push(await uploadVideo())

      expect((await publish('admin1', ids.slice(0, 3))).statusCode).toBe(201)
      const tooMany = await publish('admin1', ids)
      expect(tooMany.statusCode).toBe(400)
    })

    it('a video cannot be attached by someone else or twice', async () => {
      const theirs = await uploadVideo('spec1')
      expect((await publish('admin1', [theirs])).statusCode).toBe(400)

      const mine = await uploadVideo('admin1')
      expect((await publish('admin1', [mine])).statusCode).toBe(201)
      expect((await publish('admin1', [mine])).statusCode).toBe(400)
    })
  })

  describe('watching', () => {
    const watch = (uid: string, postId: string, mediaId: string, headers = {}) =>
      app.inject({
        method: 'GET',
        url: `/orgs/${ORG}/parent/feed/${postId}/media/${mediaId}?size=video`,
        headers: { ...as(uid), ...headers },
      })

    async function postWithVideo(data = mp4(5000)) {
      const mediaId = await uploadVideo('admin1', data)
      const postId = (await publish('admin1', [mediaId])).json().id as string
      return { mediaId, postId, data }
    }

    it('sends the whole video, saying that it can be read in parts', async () => {
      const { mediaId, postId, data } = await postWithVideo()

      const res = await watch('p1', postId, mediaId)

      expect(res.statusCode).toBe(200)
      expect(res.headers['content-type']).toBe('video/mp4')
      expect(res.headers['accept-ranges']).toBe('bytes')
      expect(res.headers['content-length']).toBe(String(data.length))
      expect(res.headers['cache-control']).toContain('private')
      expect(res.rawPayload.equals(data)).toBe(true)
    })

    it('sends just the part a player asks for', async () => {
      const { mediaId, postId, data } = await postWithVideo()

      const res = await watch('p1', postId, mediaId, { range: 'bytes=100-199' })

      expect(res.statusCode).toBe(206)
      expect(res.headers['content-range']).toBe(`bytes 100-199/${data.length}`)
      expect(res.headers['content-length']).toBe('100')
      expect(res.rawPayload.equals(data.subarray(100, 200))).toBe(true)
    })

    it('answers a request for the rest of the file in full, as the iPhone player needs', async () => {
      const { mediaId, postId, data } = await postWithVideo()

      const res = await watch('p1', postId, mediaId, { range: 'bytes=0-' })

      expect(res.statusCode).toBe(206)
      expect(res.headers['content-range']).toBe(`bytes 0-${data.length - 1}/${data.length}`)
      expect(res.headers['content-length']).toBe(String(data.length))
      expect(res.rawPayload.equals(data)).toBe(true)
    })

    it('answers 416 for a range beyond the end', async () => {
      const { mediaId, postId, data } = await postWithVideo()

      const res = await watch('p1', postId, mediaId, { range: 'bytes=99999-' })

      expect(res.statusCode).toBe(416)
      expect(res.headers['content-range']).toBe(`bytes */${data.length}`)
    })

    it('does not resend a video the device already has', async () => {
      const { mediaId, postId } = await postWithVideo()
      const first = await watch('p1', postId, mediaId)

      const again = await watch('p1', postId, mediaId, {
        'if-none-match': String(first.headers.etag),
      })

      expect(again.statusCode).toBe(304)
    })

    it('is only for parents the post is meant for', async () => {
      const { mediaId, postId } = await postWithVideo()
      db.seed(`organizations/${ORG}/children/c9`, {
        assigned: false,
        parentUserId: 'gone',
        firstName: 'Ушёл',
      })

      expect((await watch('stranger', postId, mediaId)).statusCode).toBe(403)
      expect((await watch('gone', postId, mediaId)).statusCode).toBe(403) // disconnected
      expect((await watch('p1', postId, 'not-a-media-id')).statusCode).toBe(404)
    })

    it('asking for a photo as a video (or the other way) finds nothing', async () => {
      const { postId } = await postWithVideo()
      const photoRes = await app.inject({
        method: 'POST',
        url: `/orgs/${ORG}/posts/media`,
        headers: {
          ...as('admin1'),
          ...(() => {
            const b = '----x'
            return { 'content-type': `multipart/form-data; boundary=${b}` }
          })(),
        },
        payload: Buffer.concat([
          Buffer.from(
            `------x\r\nContent-Disposition: form-data; name="photo"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`
          ),
          await poster(),
          Buffer.from('\r\n------x--\r\n'),
        ]),
      })
      const photoId = photoRes.json().mediaId as string
      const second = (await publish('admin1', [photoId])).json().id as string

      const res = await watch('p1', second, photoId)

      expect(res.statusCode).toBe(404)
      expect(postId).toBeTruthy()
    })

    it('shows the poster through the ordinary photo route', async () => {
      const { mediaId, postId } = await postWithVideo()

      const res = await app.inject({
        method: 'GET',
        url: `/orgs/${ORG}/parent/feed/${postId}/media/${mediaId}?size=thumb`,
        headers: as('p1'),
      })

      expect(res.statusCode).toBe(200)
      expect(res.headers['content-type']).toBe('image/jpeg')
    })

    it('removes the untouched original kept next to a shrunk video when the post is deleted', async () => {
      const { mediaId, postId } = await postWithVideo()
      files.set(`orgs/${ORG}/posts/${mediaId}/video.original`, Buffer.from('original'))

      const res = await app.inject({
        method: 'DELETE',
        url: `/orgs/${ORG}/posts/${postId}`,
        headers: as('admin1'),
      })

      expect(res.statusCode).toBeLessThan(300)
      expect(files.has(`orgs/${ORG}/posts/${mediaId}/video.original`)).toBe(false)
    })

    it('removes the video file when the post is deleted', async () => {
      const { mediaId, postId } = await postWithVideo()
      expect(files.has(`orgs/${ORG}/posts/${mediaId}/video`)).toBe(true)

      const res = await app.inject({
        method: 'DELETE',
        url: `/orgs/${ORG}/posts/${postId}`,
        headers: as('admin1'),
      })

      expect(res.statusCode).toBeLessThan(300)
      expect(files.has(`orgs/${ORG}/posts/${mediaId}/video`)).toBe(false)
    })
  })
})
