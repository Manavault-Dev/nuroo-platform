/**
 * Route-level tests for POST /api/parent/organizations — self-serve "basic"
 * org creation (mobile's create-organization screen). Covers the richer
 * field set added alongside the mobile create-org form: description,
 * address, website, categories, cover image, and gallery photos.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

vi.mock('firebase-admin', () => ({
  default: {
    firestore: {
      FieldValue: { serverTimestamp: () => ({ __type: 'serverTimestamp' }) },
    },
  },
}))

const mockUploadOrgMarketplaceImage = vi.fn(
  async (_orgId: string, kind: string) => `https://storage.example.com/${kind}-uploaded.jpg`
)
vi.mock('../../../domains/organizations/orgs.routes.js', async (importOriginal) => ({
  // Real zod schemas (size limits, http(s)-only URLs); only storage is faked.
  ...(await importOriginal<typeof import('../../../domains/organizations/orgs.routes.js')>()),
  parseDataImageUrl: (value: string) =>
    value.startsWith('data:image/') ? { mimeType: 'image/png', buffer: Buffer.from('fake') } : null,
  uploadOrgMarketplaceImage: (...args: Parameters<typeof mockUploadOrgMarketplaceImage>) =>
    mockUploadOrgMarketplaceImage(...args),
}))

vi.mock('../../../domains/payments/planLimits.js', () => ({
  FREE_TRIAL_DAYS: 30,
  FREE_TRIAL_PLAN_ID: 'enterprise',
}))

type DocSnap = { id: string; exists: boolean; data: () => any }

function makeFakeFirestore() {
  const store = new Map<string, any>()
  function snapFor(path: string): DocSnap {
    const data = store.get(path)
    return { id: path.split('/').pop()!, exists: data !== undefined, data: () => data }
  }
  let autoIdCounter = 0

  // Minimal query: supports chained where(field, '==', value), limit(n), get().
  function makeQuery(path: string, filters: Array<[string, unknown]> = [], max?: number): any {
    return {
      where: (field: string, _op: string, value: unknown) =>
        makeQuery(path, [...filters, [field, value]], max),
      limit: (n: number) => makeQuery(path, filters, n),
      get: async () => {
        const prefix = `${path}/`
        let docs = [...store.keys()]
          .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
          .map((p) => snapFor(p))
          .filter((snap) => filters.every(([field, value]) => snap.data()?.[field] === value))
        if (max !== undefined) docs = docs.slice(0, max)
        return { empty: docs.length === 0, docs }
      },
    }
  }

  return {
    store,
    collection: (path: string) => ({
      ...makeQuery(path),
      doc: () => {
        const id = `auto${++autoIdCounter}`
        const docPath = `organizations/${id}`
        return {
          id,
          set: async (data: any) => store.set(docPath, data),
        }
      },
    }),
  }
}

let fakeDb: ReturnType<typeof makeFakeFirestore>
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: vi.fn(() => fakeDb),
}))

async function buildApp(uid = 'creator_1'): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    ;(request as unknown as { user: { uid: string } }).user = { uid }
  })
  const { parentApiRoutes } = await import('../parent.routes.js')
  await app.register(parentApiRoutes)
  await app.ready()
  return app
}

describe('POST /api/parent/organizations', () => {
  let app: FastifyInstance

  beforeEach(() => {
    vi.clearAllMocks()
    fakeDb = makeFakeFirestore()
  })

  afterEach(async () => {
    await app?.close()
  })

  it('rejects when neither contactPhone nor whatsappNumber is provided', async () => {
    app = await buildApp()
    const res = await app.inject({
      method: 'POST',
      url: '/api/parent/organizations',
      payload: { name: 'No Contact Org' },
    })
    expect(res.statusCode).toBe(400)
  })

  it('creates a basic org with the full rich profile, uploading cover and gallery', async () => {
    app = await buildApp('creator_1')

    const res = await app.inject({
      method: 'POST',
      url: '/api/parent/organizations',
      payload: {
        name: 'Rich Org',
        contactPhone: '+996555000001',
        description: 'A great place',
        address: 'Main street 1',
        websiteUrl: 'https://example.com',
        categories: ['ABA', 'Psychology'],
        coverImageUrl: 'data:image/png;base64,ZmFrZQ==',
        photos: ['data:image/png;base64,ZmFrZQ==', 'https://already-hosted.example.com/b.jpg'],
      },
    })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ ok: true, name: 'Rich Org' })

    const orgId = res.json().orgId
    const org = fakeDb.store.get(`organizations/${orgId}`)
    expect(org).toMatchObject({
      name: 'Rich Org',
      description: 'A great place',
      address: 'Main street 1',
      websiteUrl: 'https://example.com',
      categories: ['ABA', 'Psychology'],
      coverImageUrl: 'https://storage.example.com/cover-uploaded.jpg',
      tier: 'basic',
      createdBy: 'creator_1',
      // Hand-over to the real owner goes through the marketplace claim flow,
      // which only accepts listings in this state.
      status: 'unclaimed',
    })
    expect(org.photos).toEqual([
      'https://storage.example.com/photo-uploaded.jpg',
      'https://already-hosted.example.com/b.jpg',
    ])
  })

  it('defaults optional rich fields to null/empty when omitted', async () => {
    app = await buildApp('creator_1')

    const res = await app.inject({
      method: 'POST',
      url: '/api/parent/organizations',
      payload: { name: 'Bare Org', whatsappNumber: '+996555000002' },
    })

    expect(res.statusCode).toBe(200)
    const orgId = res.json().orgId
    const org = fakeDb.store.get(`organizations/${orgId}`)
    expect(org).toMatchObject({
      description: null,
      address: null,
      websiteUrl: null,
      categories: [],
      coverImageUrl: null,
      photos: [],
    })
  })

  describe('similar organizations (duplicate protection)', () => {
    const seedImported = () =>
      fakeDb.store.set('organizations/imported_1', {
        name: 'ABC Kids',
        city: 'Бишкек',
        address: 'ул. Киевская 95',
        contactPhone: '+996 555 123 456',
        status: 'unclaimed',
        isPublicMarketplaceEnabled: true,
        isActive: true,
        createdBy: null,
      })

    it('stops with the existing listing instead of creating a second page', async () => {
      seedImported()
      app = await buildApp('director_1')

      const res = await app.inject({
        method: 'POST',
        url: '/api/parent/organizations',
        payload: { name: 'ABC Kids Center', contactPhone: '+996700000000' },
      })

      expect(res.statusCode).toBe(409)
      expect(res.json()).toMatchObject({
        code: 'SIMILAR_ORGANIZATIONS',
        matches: [{ orgId: 'imported_1', name: 'ABC Kids', claimable: true, own: false }],
      })
      // Nothing was created.
      expect([...fakeDb.store.keys()].filter((k) => k.startsWith('organizations/auto'))).toEqual([])
    })

    it('catches the same business even when the name is different but the phone matches', async () => {
      seedImported()
      app = await buildApp('director_1')

      const res = await app.inject({
        method: 'POST',
        url: '/api/parent/organizations',
        payload: { name: 'Совсем новое название', contactPhone: '0555 123 456' },
      })

      expect(res.statusCode).toBe(409)
      expect(res.json().matches[0].reasons).toContain('same_phone')
    })

    it('creates the organization once the person confirms it is a different one', async () => {
      seedImported()
      app = await buildApp('director_1')

      const res = await app.inject({
        method: 'POST',
        url: '/api/parent/organizations',
        payload: {
          name: 'ABC Kids Center',
          contactPhone: '+996700000000',
          confirmNotDuplicate: true,
        },
      })

      expect(res.statusCode).toBe(200)
      expect(fakeDb.store.get(`organizations/${res.json().orgId}`)).toMatchObject({
        name: 'ABC Kids Center',
        createdBy: 'director_1',
      })
    })

    it('does not bother the person when nothing similar exists', async () => {
      seedImported()
      app = await buildApp('director_1')

      const res = await app.inject({
        method: 'POST',
        url: '/api/parent/organizations',
        payload: { name: 'Школа танцев Ритм', contactPhone: '+996770000111' },
      })

      expect(res.statusCode).toBe(200)
    })

    it('ignores private workspaces, so their names are never revealed', async () => {
      fakeDb.store.set('organizations/private_1', {
        name: 'ABC Kids',
        isPublicMarketplaceEnabled: false,
        isActive: true,
      })
      app = await buildApp('director_1')

      const res = await app.inject({
        method: 'POST',
        url: '/api/parent/organizations',
        payload: { name: 'ABC Kids', contactPhone: '+996700000000' },
      })

      expect(res.statusCode).toBe(200)
    })
  })
})
