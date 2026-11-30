/**
 * Photos in news for parents — upload, consent, and who can see a picture.
 *
 * Real image processing (sharp) and the real access checks, over an in-memory
 * Firestore and storage bucket.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { Readable } from 'node:stream'
import sharp from 'sharp'
import { FakeDb } from './fakeFirestore.js'

const db = new FakeDb()
const files = new Map<string, Buffer>()

const bucket = {
  file: (path: string) => ({
    save: async (data: Buffer) => void files.set(path, Buffer.from(data)),
    exists: async () => [files.has(path)],
    createReadStream: () =>
      files.has(path)
        ? Readable.from([files.get(path)!])
        : new Readable({
            read() {
              this.destroy(Object.assign(new Error('No such object'), { code: 404 }))
            },
          }),
    delete: async () => void files.delete(path),
  }),
}

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => db,
  getStorageBucket: async () => bucket,
}))
const mockAudit = vi.fn()
vi.mock('../../../infrastructure/audit/audit.js', () => ({
  writeAudit: (...a: unknown[]) => mockAudit(...a),
}))
const mockDispatchToMany = vi.fn().mockResolvedValue(undefined)
vi.mock('../../../modules/notifications/index.js', () => ({
  dispatchToMany: (...args: unknown[]) => mockDispatchToMany(...args),
}))

const ORG = 'o1'
const consent = (granted: boolean) => ({
  granted,
  recordedBy: 'admin1',
  recordedAt: new Date(),
  note: null,
})

function seedWorld() {
  db.docs.clear()
  files.clear()
  db.seed(`organizations/${ORG}`, { name: 'ABC Center' })
  db.seed(`organizations/${ORG}/members/admin1`, { role: 'org_admin', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec1`, { role: 'specialist', status: 'active' })
  db.seed(`organizations/${ORG}/members/spec2`, { role: 'specialist', status: 'active' })
  db.seed('specialists/spec1', { fullName: 'Айгуль' })

  // c1,c3 are in spec1's group g1; c2 is not. c4 was disconnected.
  db.seed(`organizations/${ORG}/children/c1`, {
    assigned: true,
    parentUserId: 'p1',
    assignedSpecialistId: 'spec1',
    firstName: 'Адам',
    photoConsent: consent(true),
  })
  db.seed(`organizations/${ORG}/children/c2`, {
    assigned: true,
    parentUserId: 'p2',
    assignedSpecialistId: 'spec2',
    firstName: 'Алина',
  })
  db.seed(`organizations/${ORG}/children/c3`, {
    assigned: true,
    parentUserId: 'p3',
    assignedSpecialistId: 'spec1',
    firstName: 'Бекзат',
    photoConsent: consent(true),
  })
  db.seed(`organizations/${ORG}/children/c4`, {
    assigned: false,
    parentUserId: 'p4',
    assignedSpecialistId: 'spec1',
    firstName: 'Ушёл',
  })
  db.seed('specialists/spec1/groups/g1', { orgId: ORG, name: 'Утро' })
  db.seed('specialists/spec1/groups/g1/parents/p1', { childIds: ['c1'] })
  db.seed('specialists/spec1/groups/g1/parents/p3', { childIds: ['c3'] })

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

const jpeg = (w = 800, h = 600) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 40, b: 40 } } })
    .jpeg()
    .toBuffer()

function multipartBody(
  file: Buffer,
  opts: { filename?: string; type?: string; field?: string } = {}
) {
  const boundary = `----test${Math.random().toString(16).slice(2)}`
  const head = `--${boundary}\r\nContent-Disposition: form-data; name="${opts.field ?? 'photo'}"; filename="${opts.filename ?? 'photo.jpg'}"\r\nContent-Type: ${opts.type ?? 'image/jpeg'}\r\n\r\n`
  return {
    payload: Buffer.concat([Buffer.from(head), file, Buffer.from(`\r\n--${boundary}--\r\n`)]),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  }
}

describe('photos in news for parents', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    seedWorld()
    mockDispatchToMany.mockClear()
    mockAudit.mockClear()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const upload = async (
    uid: string,
    file: Buffer,
    opts?: Parameters<typeof multipartBody>[1],
    orgId = ORG
  ) => {
    const { payload, headers } = multipartBody(file, opts)
    return app.inject({
      method: 'POST',
      url: `/orgs/${orgId}/posts/media`,
      headers: { ...as(uid), ...headers },
      payload,
    })
  }
  const uploadOk = async (uid: string, file?: Buffer): Promise<string> => {
    const res = await upload(uid, file ?? (await jpeg()))
    expect(res.statusCode).toBe(201)
    return res.json().mediaId
  }
  const publish = (uid: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: `/orgs/${ORG}/posts`, headers: as(uid), payload })

  const groupPhotoPost = (mediaIds: string[], extra: Record<string, unknown> = {}) => ({
    type: 'activity_update',
    body: 'Лепили',
    audience: { type: 'group', groupId: 'g1' },
    mediaIds,
    ...extra,
  })

  // ── uploading ─────────────────────────────────────────────────────────────

  describe('uploading', () => {
    it('stores a full-size and a thumbnail, privately, and records who uploaded it', async () => {
      const res = await upload('spec1', await jpeg())

      expect(res.statusCode).toBe(201)
      const { mediaId } = res.json()
      expect([...files.keys()].sort()).toEqual([
        `orgs/${ORG}/posts/${mediaId}/full.jpg`,
        `orgs/${ORG}/posts/${mediaId}/medium.jpg`,
        `orgs/${ORG}/posts/${mediaId}/thumb.jpg`,
      ])
      const stored = db.docs.get(`organizations/${ORG}/postMedia/${mediaId}`)
      expect(stored).toMatchObject({ uploadedBy: 'spec1', postId: null })
    })

    it('shrinks a phone-sized photo and makes a small thumbnail', async () => {
      const { mediaId } = (await upload('spec1', await jpeg(4000, 3000))).json()

      const full = await sharp(files.get(`orgs/${ORG}/posts/${mediaId}/full.jpg`)!).metadata()
      const thumb = await sharp(files.get(`orgs/${ORG}/posts/${mediaId}/thumb.jpg`)!).metadata()
      const medium = await sharp(files.get(`orgs/${ORG}/posts/${mediaId}/medium.jpg`)!).metadata()
      expect(Math.max(full.width!, full.height!)).toBe(1600)
      expect(Math.max(medium.width!, medium.height!)).toBe(960)
      expect(Math.max(thumb.width!, thumb.height!)).toBe(480)
    })

    it('removes EXIF data such as the place a child was photographed', async () => {
      const tagged = await sharp({
        create: { width: 400, height: 300, channels: 3, background: '#fff' },
      })
        .withExif({ IFD0: { Copyright: 'secret-location-marker' } })
        .jpeg()
        .toBuffer()
      expect((await sharp(tagged).metadata()).exif).toBeDefined()

      const { mediaId } = (await upload('spec1', tagged)).json()

      for (const size of ['full', 'medium', 'thumb']) {
        const out = files.get(`orgs/${ORG}/posts/${mediaId}/${size}.jpg`)!
        expect((await sharp(out).metadata()).exif).toBeUndefined()
        expect(out.includes(Buffer.from('secret-location-marker'))).toBe(false)
      }
    })

    it('applies the camera rotation before dropping it, so the picture is not sideways', async () => {
      const rotated = await sharp({
        create: { width: 300, height: 200, channels: 3, background: '#0a0' },
      })
        .jpeg()
        .withMetadata({ orientation: 6 })
        .toBuffer()

      const res = (await upload('spec1', rotated)).json()

      expect(res.width).toBe(200)
      expect(res.height).toBe(300)
    })

    it('accepts PNG and WebP and stores them as JPEG', async () => {
      const png = await sharp({
        create: { width: 100, height: 100, channels: 3, background: '#00f' },
      })
        .png()
        .toBuffer()
      const webp = await sharp({
        create: { width: 100, height: 100, channels: 3, background: '#0ff' },
      })
        .webp()
        .toBuffer()

      for (const [file, type, filename] of [
        [png, 'image/png', 'a.png'],
        [webp, 'image/webp', 'a.webp'],
      ] as const) {
        const { mediaId } = (await upload('spec1', file, { type, filename })).json()
        expect(
          (await sharp(files.get(`orgs/${ORG}/posts/${mediaId}/full.jpg`)!).metadata()).format
        ).toBe('jpeg')
      }
    })

    it('rejects anything that is not really a photo, whatever it is called', async () => {
      const svg = Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>'
      )
      const text = Buffer.from('just some text pretending to be a picture')

      for (const [file, opts] of [
        [svg, { filename: 'x.svg', type: 'image/svg+xml' }],
        [svg, { filename: 'x.jpg', type: 'image/jpeg' }],
        [text, { filename: 'x.jpg', type: 'image/jpeg' }],
        [Buffer.from('%PDF-1.4 fake'), { filename: 'x.jpg', type: 'image/jpeg' }],
      ] as const) {
        const res = await upload('spec1', file, opts)
        expect(res.statusCode).toBe(400)
        expect(res.json().code).toBe('UNSUPPORTED_IMAGE')
      }
      expect(files.size).toBe(0)
    })

    it('rejects a file that is too big', async () => {
      const res = await upload('spec1', Buffer.alloc(11 * 1024 * 1024, 1))
      expect(res.statusCode).toBe(413)
      expect(files.size).toBe(0)
    })

    it('needs a file', async () => {
      const res = await upload('spec1', Buffer.alloc(0))
      expect(res.statusCode).toBe(400)
    })

    it('is for staff only', async () => {
      expect((await upload('p1', await jpeg())).statusCode).toBe(403)
      expect((await upload('admin1', await jpeg(), undefined, 'o2')).statusCode).toBe(403)
    })

    it('stops someone from piling up unpublished photos', async () => {
      for (let i = 0; i < 40; i++) {
        db.seed(`organizations/${ORG}/postMedia/old${i}`, {
          uploadedBy: 'spec1',
          postId: null,
          deletedAt: null,
        })
      }
      const res = await upload('spec1', await jpeg())
      expect(res.statusCode).toBe(429)
    })
  })

  // ── consent ───────────────────────────────────────────────────────────────

  describe('photo consent', () => {
    it('blocks a whole-organization photo post while any child lacks consent', async () => {
      const mediaId = await uploadOk('admin1')

      const res = await publish('admin1', {
        type: 'announcement',
        body: 'Праздник',
        audience: { type: 'organization' },
        mediaIds: [mediaId],
      })

      expect(res.statusCode).toBe(422)
      expect(res.json()).toMatchObject({ code: 'PHOTO_CONSENT_MISSING', missing: 1, total: 3 })
      // nothing was published and the photo is still waiting
      expect([...db.docs.keys()].some((k) => k.includes('/posts/'))).toBe(false)
      expect(db.docs.get(`organizations/${ORG}/postMedia/${mediaId}`)?.postId).toBeNull()
    })

    it('lets the photo through once every child in the audience has consent', async () => {
      db.seed(`organizations/${ORG}/children/c2`, {
        assigned: true,
        parentUserId: 'p2',
        firstName: 'Алина',
        photoConsent: consent(true),
      })
      const mediaId = await uploadOk('admin1')

      const res = await publish('admin1', {
        type: 'announcement',
        body: 'Праздник',
        audience: { type: 'organization' },
        mediaIds: [mediaId],
      })

      expect(res.statusCode).toBe(201)
      expect(res.json().media).toEqual([expect.objectContaining({ id: mediaId })])
    })

    it('a withdrawn consent counts as no consent', async () => {
      db.seed(`organizations/${ORG}/children/c1`, {
        assigned: true,
        parentUserId: 'p1',
        assignedSpecialistId: 'spec1',
        firstName: 'Адам',
        photoConsent: consent(false),
      })
      const res = await publish('spec1', groupPhotoPost([await uploadOk('spec1')]))
      expect(res.statusCode).toBe(422)
      expect(res.json().missing).toBe(1)
    })

    it('a group photo needs consent from that group only, not from the whole organization', async () => {
      // c2 (not in the group) has no consent — and must not matter
      const res = await publish('spec1', groupPhotoPost([await uploadOk('spec1')]))
      expect(res.statusCode).toBe(201)
    })

    it("a photo of one child needs that child's consent", async () => {
      const ok = await publish('spec1', {
        type: 'child_update',
        body: 'Молодец',
        audience: { type: 'child', childId: 'c1' },
        mediaIds: [await uploadOk('spec1')],
      })
      expect(ok.statusCode).toBe(201)

      db.seed(`organizations/${ORG}/children/c3`, {
        assigned: true,
        parentUserId: 'p3',
        assignedSpecialistId: 'spec1',
        firstName: 'Бекзат',
      })
      const blocked = await publish('spec1', {
        type: 'child_update',
        body: 'Молодец',
        audience: { type: 'child', childId: 'c3' },
        mediaIds: [await uploadOk('spec1')],
      })
      expect(blocked.statusCode).toBe(422)
    })

    it('does not ask for consent for a post without photos', async () => {
      const res = await publish('admin1', {
        type: 'announcement',
        body: 'Выходной',
        audience: { type: 'organization' },
      })
      expect(res.statusCode).toBe(201)
    })

    it('tells the composer how many children still lack consent, before publishing', async () => {
      const ask = (uid: string, audience: Record<string, unknown>) =>
        app.inject({
          method: 'POST',
          url: `/orgs/${ORG}/posts/photo-eligibility`,
          headers: as(uid),
          payload: { audience },
        })

      expect((await ask('admin1', { type: 'organization' })).json()).toEqual({
        eligible: false,
        total: 3,
        missing: 1,
      })
      expect((await ask('spec1', { type: 'group', groupId: 'g1' })).json()).toEqual({
        eligible: true,
        total: 2,
        missing: 0,
      })
      // the same permission rules as publishing
      expect((await ask('spec1', { type: 'organization' })).statusCode).toBe(403)
      expect((await ask('p1', { type: 'organization' })).statusCode).toBe(403)
    })

    it('only an org admin can record or withdraw consent, and it is logged', async () => {
      const put = (uid: string, granted: boolean, childId = 'c2') =>
        app.inject({
          method: 'PUT',
          url: `/orgs/${ORG}/children/${childId}/photo-consent`,
          headers: as(uid),
          payload: { granted, note: 'подписано' },
        })

      expect((await put('spec1', true)).statusCode).toBe(403)
      expect((await put('p2', true)).statusCode).toBe(403)

      const res = await put('admin1', true)
      expect(res.statusCode).toBe(200)
      expect(db.docs.get(`organizations/${ORG}/children/c2`)?.photoConsent).toMatchObject({
        granted: true,
        recordedBy: 'admin1',
        note: 'подписано',
      })
      expect(mockAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'child.photo_consent_changed',
          actorId: 'admin1',
          after: { granted: true },
        })
      )

      await put('admin1', false)
      expect(db.docs.get(`organizations/${ORG}/children/c2`)?.photoConsent).toMatchObject({
        granted: false,
      })
    })

    it('cannot record consent for a child who is not in the organization', async () => {
      const gone = await app.inject({
        method: 'PUT',
        url: `/orgs/${ORG}/children/c4/photo-consent`,
        headers: as('admin1'),
        payload: { granted: true },
      })
      const missing = await app.inject({
        method: 'PUT',
        url: `/orgs/${ORG}/children/nope/photo-consent`,
        headers: as('admin1'),
        payload: { granted: true },
      })
      expect(gone.statusCode).toBe(404)
      expect(missing.statusCode).toBe(404)
    })

    it('lists every child with their consent for the admin', async () => {
      const res = await app.inject({
        method: 'GET',
        url: `/orgs/${ORG}/photo-consents`,
        headers: as('admin1'),
      })

      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({ total: 3, granted: 2 })
      expect(
        res.json().children.map((c: { name: string; granted: boolean }) => [c.name, c.granted])
      ).toEqual([
        ['Адам', true],
        ['Алина', false],
        ['Бекзат', true],
      ])
      expect(
        (
          await app.inject({
            method: 'GET',
            url: `/orgs/${ORG}/photo-consents`,
            headers: as('spec1'),
          })
        ).statusCode
      ).toBe(403)
    })
  })

  // ── attaching photos to a post ────────────────────────────────────────────

  describe('attaching photos', () => {
    it('allows a post of photos only, but not an empty post', async () => {
      const photoOnly = await publish(
        'spec1',
        groupPhotoPost([await uploadOk('spec1')], { body: '' })
      )
      expect(photoOnly.statusCode).toBe(201)

      const empty = await publish('spec1', groupPhotoPost([], { body: '  ' }))
      expect(empty.statusCode).toBe(400)
      expect(empty.json().code).toBe('EMPTY_POST')
    })

    it('rejects a photo that is not yours, unknown, or already used', async () => {
      const mine = await uploadOk('spec1')
      const theirs = await uploadOk('spec2')

      expect((await publish('spec1', groupPhotoPost([theirs]))).json().code).toBe('MEDIA_INVALID')
      expect((await publish('spec1', groupPhotoPost(['does-not-exist-id']))).json().code).toBe(
        'MEDIA_INVALID'
      )

      expect((await publish('spec1', groupPhotoPost([mine]))).statusCode).toBe(201)
      expect((await publish('spec1', groupPhotoPost([mine]))).json().code).toBe('MEDIA_INVALID')
    })

    it('marks the photos as belonging to the post it created', async () => {
      const mediaId = await uploadOk('spec1')
      const created = (await publish('spec1', groupPhotoPost([mediaId]))).json()
      expect(db.docs.get(`organizations/${ORG}/postMedia/${mediaId}`)?.postId).toBe(created.id)
    })

    it('allows at most 10 photos in a post', async () => {
      const ids = Array.from({ length: 11 }, (_, i) => `media-id-${i}-xxxx`)
      expect((await publish('spec1', groupPhotoPost(ids))).statusCode).toBe(400)
    })

    it('does not mention photos or text in the notification', async () => {
      await publish('spec1', groupPhotoPost([await uploadOk('spec1')], { body: 'секретный текст' }))
      await new Promise((r) => setTimeout(r, 20))

      const payload = mockDispatchToMany.mock.calls[0][1]
      expect(JSON.stringify(payload)).not.toMatch(/секретный|фото|photo/i)
    })
  })

  // ── who can see a picture ─────────────────────────────────────────────────

  describe('who can see a photo', () => {
    let postId: string
    let mediaId: string
    const parentMedia = (uid: string, size = '', pid = postId, mid = mediaId, org = ORG) =>
      app.inject({
        method: 'GET',
        url: `/orgs/${org}/parent/feed/${pid}/media/${mid}${size}`,
        headers: as(uid),
      })

    beforeEach(async () => {
      mediaId = await uploadOk('spec1')
      postId = (await publish('spec1', groupPhotoPost([mediaId]))).json().id
    })

    it('a parent in the audience gets the picture, private and inline', async () => {
      const res = await parentMedia('p1')

      expect(res.statusCode).toBe(200)
      expect(res.headers['content-type']).toBe('image/jpeg')
      expect(res.headers['cache-control']).toContain('private')
      expect(res.headers['x-content-type-options']).toBe('nosniff')
      expect(res.rawPayload.length).toBeGreaterThan(100)
    })

    it('serves the small version by default and the big one on request', async () => {
      const big = await uploadOk('spec1', await jpeg(3000, 2000))
      const pid = (await publish('spec1', groupPhotoPost([big]))).json().id

      const thumb = await sharp((await parentMedia('p1', '', pid, big)).rawPayload).metadata()
      const full = await sharp(
        (await parentMedia('p1', '?size=full', pid, big)).rawPayload
      ).metadata()

      expect(thumb.width).toBe(480)
      expect(full.width).toBe(1600)
    })

    it('serves a medium version for wide cells, and the full one for posts that predate it', async () => {
      const big = await uploadOk('spec1', await jpeg(3000, 2000))
      const pid = (await publish('spec1', groupPhotoPost([big]))).json().id

      const medium = await sharp(
        (await parentMedia('p1', '?size=medium', pid, big)).rawPayload
      ).metadata()
      files.delete(`orgs/${ORG}/posts/${big}/medium.jpg`) // an older post: no medium file
      const fallback = await sharp(
        (await parentMedia('p1', '?size=medium', pid, big)).rawPayload
      ).metadata()

      expect(medium.width).toBe(960)
      expect(fallback.width).toBe(1600)
    })

    it('lets the device keep a picture for a week, and does not resend one it already has', async () => {
      const first = await parentMedia('p1')
      const etag = String(first.headers.etag)

      expect(first.headers['cache-control']).toBe('private, max-age=604800, immutable')
      // a login-dependent cache key would make the device forget every picture hourly
      expect(first.headers.vary).toBeUndefined()

      const again = await app.inject({
        method: 'GET',
        url: `/orgs/${ORG}/parent/feed/${postId}/media/${mediaId}`,
        headers: { ...as('p1'), 'if-none-match': etag },
      })
      expect(again.statusCode).toBe(304)
      expect(again.rawPayload.length).toBe(0)
    })

    it('does not answer 304 to a parent who may not see the picture', async () => {
      const etag = String((await parentMedia('p1')).headers.etag)

      const other = await app.inject({
        method: 'GET',
        url: `/orgs/${ORG}/parent/feed/${postId}/media/${mediaId}`,
        headers: { ...as('p2'), 'if-none-match': etag },
      })

      expect(other.statusCode).toBe(404)
    })

    it('parents outside the audience get "not found" — as if it did not exist', async () => {
      const notInGroup = await parentMedia('p2')
      const missing = await parentMedia('p1', '', postId, 'no-such-media')
      expect(notInGroup.statusCode).toBe(404)
      expect(notInGroup.json()).toEqual(missing.json())
    })

    it("a photo of one child is for that child's family only", async () => {
      const m = await uploadOk('spec1')
      const pid = (
        await publish('spec1', {
          type: 'child_update',
          body: 'x',
          audience: { type: 'child', childId: 'c1' },
          mediaIds: [m],
        })
      ).json().id

      expect((await parentMedia('p1', '', pid, m)).statusCode).toBe(200)
      expect((await parentMedia('p3', '', pid, m)).statusCode).toBe(404)
    })

    it('a photo cannot be reached through a different post', async () => {
      const other = await uploadOk('spec1')
      await publish('spec1', groupPhotoPost([other]))
      // p1 may see both posts, but the first photo does not belong to the second post
      const secondPost = (await publish('spec1', groupPhotoPost([await uploadOk('spec1')]))).json()
        .id

      expect((await parentMedia('p1', '', secondPost, mediaId)).statusCode).toBe(404)
    })

    it('a disconnected parent, a parent of another organization and a stranger get nothing', async () => {
      expect((await parentMedia('p4')).statusCode).toBe(403)
      expect((await parentMedia('p9')).statusCode).toBe(403)
      expect((await parentMedia('nobody')).statusCode).toBe(403)
      expect(
        (
          await app.inject({
            method: 'GET',
            url: `/orgs/${ORG}/parent/feed/${postId}/media/${mediaId}`,
          })
        ).statusCode
      ).toBe(401)
    })

    it('deleting the post removes the picture for everyone, and the files from storage', async () => {
      expect(files.size).toBe(3) // full, medium, thumb

      const del = await app.inject({
        method: 'DELETE',
        url: `/orgs/${ORG}/posts/${postId}`,
        headers: as('spec1'),
      })

      expect(del.statusCode).toBe(200)
      expect((await parentMedia('p1')).statusCode).toBe(404)
      expect(files.size).toBe(0)
      expect(db.docs.get(`organizations/${ORG}/postMedia/${mediaId}`)?.deletedAt).toBeTruthy()
    })

    it('the feed lists photos by id and size only — never as a link', async () => {
      const feed = await app.inject({
        method: 'GET',
        url: `/orgs/${ORG}/parent/feed`,
        headers: as('p1'),
      })

      const item = feed.json().items[0]
      expect(item.media).toEqual([{ id: mediaId, width: 800, height: 600 }])
      expect(JSON.stringify(item)).not.toMatch(/https?:|storage|\.jpg/)
    })

    it('staff: the uploader and admins can preview; other staff and parents cannot', async () => {
      const pending = await uploadOk('spec1')
      const preview = (uid: string) =>
        app.inject({ method: 'GET', url: `/orgs/${ORG}/posts/media/${pending}`, headers: as(uid) })

      expect((await preview('spec1')).statusCode).toBe(200)
      expect((await preview('admin1')).statusCode).toBe(200)
      expect((await preview('spec2')).statusCode).toBe(404)
      expect((await preview('p1')).statusCode).toBe(403)
    })
  })
})
