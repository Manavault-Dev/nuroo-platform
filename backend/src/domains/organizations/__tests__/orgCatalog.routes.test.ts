/**
 * Platform-admin catalog of unowned marketplace listings: bulk import,
 * listing, editing, removal and hand-over codes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

// ─── Mocks (hoisted before real imports) ─────────────────────────────────────

let requirePlatformAdminImpl: (...args: unknown[]) => Promise<unknown> = vi
  .fn()
  .mockResolvedValue(undefined)
vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requirePlatformAdmin: (...args: unknown[]) => requirePlatformAdminImpl(...args),
  requireOrgMember: vi.fn(),
}))

const mockWriteAudit = vi.fn()
vi.mock('../../../infrastructure/audit/audit.js', () => ({
  writeAudit: (...args: unknown[]) => mockWriteAudit(...args),
}))

const mockGeocode = vi.fn()
vi.mock('../../../infrastructure/geocoding/googleGeocoding.service.js', () => ({
  geocodeAddress: (...args: unknown[]) => mockGeocode(...args),
}))

const mockUpload = vi.fn()
vi.mock('../orgs.routes.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../orgs.routes.js')>()),
  uploadOrgMarketplaceImage: (...args: unknown[]) => mockUpload(...args),
}))

vi.mock('firebase-admin', () => {
  const ts = (iso: string) => ({ __type: 'timestamp', toDate: () => new Date(iso) })
  return {
    default: {
      firestore: {
        FieldValue: { delete: () => ({ __type: 'delete' }) },
        Timestamp: {
          now: () => ts(new Date().toISOString()),
          fromDate: (d: Date) => ts(d.toISOString()),
        },
      },
    },
  }
})

vi.mock('../../payments/planLimits.js', () => ({
  FREE_TRIAL_DAYS: 30,
  FREE_TRIAL_PLAN_ID: 'enterprise',
}))

// ─── Minimal in-memory Firestore fake ────────────────────────────────────────

type Doc = Record<string, any>

function makeFakeFirestore(seed: Record<string, Doc> = {}) {
  const store = new Map<string, Doc>(Object.entries(seed))
  let autoId = 0

  function apply(path: string, data: Doc, merge = true) {
    const next = merge ? { ...store.get(path), ...data } : { ...data }
    for (const key of Object.keys(next)) {
      if (next[key]?.__type === 'delete') delete next[key]
    }
    store.set(path, next)
  }

  const snapFor = (path: string) => ({
    id: path.split('/').pop()!,
    exists: store.has(path),
    data: () => store.get(path),
    ref: makeDocRef(path),
  })

  function makeDocRef(path: string): any {
    return {
      id: path.split('/').pop()!,
      path,
      get: async () => snapFor(path),
      set: async (data: Doc, opts?: { merge?: boolean }) => apply(path, data, !!opts?.merge),
      update: async (data: Doc) => apply(path, data),
      delete: async () => {
        store.delete(path)
      },
    }
  }

  function makeCollectionRef(path: string): any {
    const filters: Array<[string, any]> = []
    const ref: any = {
      doc: (id?: string) => makeDocRef(`${path}/${id ?? `auto${++autoId}`}`),
      where: (field: string, _op: string, value: any) => {
        filters.push([field, value])
        return ref
      },
      get: async () => {
        const prefix = `${path}/`
        const docs = [...store.keys()]
          .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
          .map(snapFor)
          .filter((d) => filters.every(([f, v]) => d.data()?.[f] === v))
        return { empty: docs.length === 0, docs, size: docs.length }
      },
    }
    return ref
  }

  const db = {
    doc: (path: string) => makeDocRef(path),
    collection: (path: string) => makeCollectionRef(path),
  }
  return { db, store }
}

let fakeDb: ReturnType<typeof makeFakeFirestore>

vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: vi.fn(() => fakeDb.db),
}))

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function buildApp(uid = 'admin_1'): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    ;(request as unknown as { user: { uid: string } }).user = { uid }
  })
  const { orgCatalogRoute } = await import('../orgCatalog.routes.js')
  await app.register(orgCatalogRoute)
  await app.ready()
  return app
}

const unclaimedOrg = (extra: Doc = {}): Doc => ({
  name: 'Sunny Kids',
  address: 'Chui 1',
  city: 'Bishkek',
  country: 'KG',
  status: 'unclaimed',
  isActive: true,
  createdBy: null,
  ...extra,
})

describe('orgCatalog routes', () => {
  let app: FastifyInstance

  beforeEach(() => {
    vi.clearAllMocks()
    requirePlatformAdminImpl = vi.fn().mockResolvedValue(undefined)
    mockGeocode.mockResolvedValue({ lat: 42.87, lng: 74.59 })
    mockUpload.mockResolvedValue('https://storage.example.com/uploaded.jpg')
    fakeDb = makeFakeFirestore()
  })
  afterEach(async () => {
    await app?.close()
  })

  const denyNonAdmin = () => {
    requirePlatformAdminImpl = vi.fn(
      async (_req: unknown, reply: { code: (n: number) => { send: (b: unknown) => void } }) => {
        reply.code(403).send({ error: 'Platform admin access required' })
      }
    )
  }

  describe('access', () => {
    it.each([
      ['GET', '/admin/orgs/unclaimed'],
      ['POST', '/admin/orgs/import/bulk'],
      ['PATCH', '/admin/orgs/org1'],
      ['DELETE', '/admin/orgs/org1'],
      ['POST', '/admin/orgs/org1/transfer'],
    ] as const)('%s %s is closed to non-admins', async (method, url) => {
      denyNonAdmin()
      app = await buildApp('someone')
      const res = await app.inject({ method, url, payload: {} })
      expect(res.statusCode).toBe(403)
    })
  })

  describe('bulk import', () => {
    it('creates unowned, geocoded, public listings and reports a summary', async () => {
      app = await buildApp()
      const res = await app.inject({
        method: 'POST',
        url: '/admin/orgs/import/bulk',
        payload: {
          rows: [
            { name: 'Alpha', address: 'Street 1', city: 'Bishkek', contactPhone: '+996555111222' },
            { name: 'Beta', whatsappNumber: '+996555333444', categories: ['ABA'] },
          ],
        },
      })

      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({ created: 2, duplicates: 0, failed: 0 })

      const orgs = [...fakeDb.store.entries()].filter(([k]) => k.startsWith('organizations/'))
      expect(orgs).toHaveLength(2)
      const alpha = orgs.map(([, v]) => v).find((v) => v.name === 'Alpha')!
      expect(alpha).toMatchObject({
        status: 'unclaimed',
        createdBy: null,
        importedBy: 'admin_1',
        isPublicMarketplaceEnabled: true,
        lat: 42.87,
        lng: 74.59,
      })
      // No member is ever written for an imported listing.
      expect([...fakeDb.store.keys()].some((k) => k.includes('/members/'))).toBe(false)
    })

    it('skips rows that match an existing listing and repeats within the same upload', async () => {
      fakeDb = makeFakeFirestore({
        'organizations/existing': { name: 'Лого Мир', address: 'ул. Чуй, 1' },
      })
      app = await buildApp()

      const res = await app.inject({
        method: 'POST',
        url: '/admin/orgs/import/bulk',
        payload: {
          rows: [
            { name: ' лого-мир ', address: 'ул Чуй 1' },
            { name: 'New One', address: 'A 1' },
            { name: 'new one', address: 'a-1' },
          ],
        },
      })

      expect(res.json()).toMatchObject({ created: 1, duplicates: 2 })
      expect(res.json().results.map((r: { status: string }) => r.status)).toEqual([
        'duplicate',
        'created',
        'duplicate',
      ])
    })

    it('keeps going when one row fails', async () => {
      mockGeocode.mockRejectedValueOnce(new Error('geocoder down'))
      app = await buildApp()

      const res = await app.inject({
        method: 'POST',
        url: '/admin/orgs/import/bulk',
        payload: { rows: [{ name: 'Broken', address: 'X 1' }, { name: 'Fine' }] },
      })

      expect(res.json()).toMatchObject({ created: 1, failed: 1 })
    })

    it('rejects an empty upload and an unsafe website', async () => {
      app = await buildApp()
      const empty = await app.inject({
        method: 'POST',
        url: '/admin/orgs/import/bulk',
        payload: { rows: [] },
      })
      expect(empty.statusCode).toBe(400)

      const unsafe = await app.inject({
        method: 'POST',
        url: '/admin/orgs/import/bulk',
        payload: { rows: [{ name: 'Evil', websiteUrl: 'javascript:alert(1)' }] },
      })
      expect(unsafe.statusCode).toBe(400)
    })
  })

  describe('listing', () => {
    it('lists only listings without an owner', async () => {
      fakeDb = makeFakeFirestore({
        'organizations/a': unclaimedOrg({ name: 'A', lat: 1, lng: 2 }),
        'organizations/b': { name: 'B', status: 'active' },
        'organizations/c': { name: 'C' },
      })
      app = await buildApp()

      const res = await app.inject({ method: 'GET', url: '/admin/orgs/unclaimed' })

      expect(res.json().organizations).toHaveLength(1)
      expect(res.json().organizations[0]).toMatchObject({ orgId: 'a', name: 'A', hasPin: true })
    })

    it('is never cached, so the list refreshes right after an import or edit', async () => {
      fakeDb = makeFakeFirestore({ 'organizations/a': unclaimedOrg({ name: 'A' }) })
      app = await buildApp()

      const res = await app.inject({ method: 'GET', url: '/admin/orgs/unclaimed' })

      expect(res.headers['cache-control']).toBe('no-store')
    })
  })

  describe('editing', () => {
    it('updates fields, re-geocodes a changed address and uploads new images', async () => {
      fakeDb = makeFakeFirestore({ 'organizations/o1': unclaimedOrg() })
      app = await buildApp()

      const res = await app.inject({
        method: 'PATCH',
        url: '/admin/orgs/o1',
        payload: {
          description: 'Nice place',
          address: 'New street 5',
          contactPhone: '+996700000000',
          logoUrl: 'data:image/png;base64,ZmFrZQ==',
          photos: ['https://img.example.com/a.jpg'],
        },
      })

      expect(res.statusCode).toBe(200)
      expect(mockGeocode).toHaveBeenCalledWith('New street 5', { country: 'KG', city: 'Bishkek' })
      expect(fakeDb.store.get('organizations/o1')).toMatchObject({
        description: 'Nice place',
        address: 'New street 5',
        contactPhone: '+996700000000',
        logoUrl: 'https://storage.example.com/uploaded.jpg',
        photos: ['https://img.example.com/a.jpg'],
        lat: 42.87,
      })
      expect(mockWriteAudit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'organization.admin_updated' })
      )
    })

    it('refuses an organization that already has an owner', async () => {
      fakeDb = makeFakeFirestore({ 'organizations/o1': unclaimedOrg({ status: 'active' }) })
      app = await buildApp()

      const res = await app.inject({
        method: 'PATCH',
        url: '/admin/orgs/o1',
        payload: { description: 'x' },
      })

      expect(res.statusCode).toBe(409)
      expect(fakeDb.store.get('organizations/o1')!.description).toBeUndefined()
    })

    it('returns 404 for a missing organization', async () => {
      app = await buildApp()
      const res = await app.inject({ method: 'PATCH', url: '/admin/orgs/nope', payload: {} })
      expect(res.statusCode).toBe(404)
    })
  })

  describe('removal', () => {
    it('removes an unowned listing and audits it', async () => {
      fakeDb = makeFakeFirestore({ 'organizations/o1': unclaimedOrg() })
      app = await buildApp()

      const res = await app.inject({ method: 'DELETE', url: '/admin/orgs/o1' })

      expect(res.statusCode).toBe(200)
      expect(fakeDb.store.has('organizations/o1')).toBe(false)
      expect(mockWriteAudit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'organization.admin_removed' })
      )
    })

    it('never deletes an organization that has an owner', async () => {
      fakeDb = makeFakeFirestore({ 'organizations/o1': unclaimedOrg({ status: 'active' }) })
      app = await buildApp()

      const res = await app.inject({ method: 'DELETE', url: '/admin/orgs/o1' })

      expect(res.statusCode).toBe(409)
      expect(fakeDb.store.has('organizations/o1')).toBe(true)
    })
  })

  describe('hand-over code', () => {
    it('creates a one-time platform-issued code and replaces the earlier one', async () => {
      fakeDb = makeFakeFirestore({ 'organizations/o1': unclaimedOrg() })
      app = await buildApp()

      const first = (await app.inject({ method: 'POST', url: '/admin/orgs/o1/transfer' })).json()
      const second = (await app.inject({ method: 'POST', url: '/admin/orgs/o1/transfer' })).json()

      expect(first.transfer.code).toMatch(/^[A-Z2-9]{8}$/)
      expect(fakeDb.store.get(`invites/${first.transfer.code}`)!.isActive).toBe(false)
      expect(fakeDb.store.get(`invites/${second.transfer.code}`)).toMatchObject({
        orgId: 'o1',
        type: 'ownership_transfer',
        byPlatformAdmin: true,
        transferFrom: 'admin_1',
        isActive: true,
        maxUses: 1,
      })
    })

    it('refuses an organization that already has an owner', async () => {
      fakeDb = makeFakeFirestore({ 'organizations/o1': unclaimedOrg({ status: 'active' }) })
      app = await buildApp()
      const res = await app.inject({ method: 'POST', url: '/admin/orgs/o1/transfer' })
      expect(res.statusCode).toBe(409)
    })
  })
})
