/**
 * Ownership transfer: the owner creates a one-time code
 * (POST /orgs/:orgId/transfer); the new owner redeems it through
 * POST /invites/accept, which makes them org_admin and removes the sender.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

// ─── Mocks (hoisted before real imports) ─────────────────────────────────────

const mockWriteAudit = vi.fn()
vi.mock('../../../infrastructure/audit/audit.js', () => ({
  writeAudit: (...args: unknown[]) => mockWriteAudit(...args),
}))

vi.mock('firebase-admin', () => {
  const ts = (iso: string) => ({
    __type: 'timestamp',
    toDate: () => new Date(iso),
  })
  return {
    default: {
      firestore: {
        FieldValue: { delete: () => ({ __type: 'delete' }), increment: (n: number) => n },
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
  checkOrgCanAddSpecialist: vi.fn().mockResolvedValue({ ok: true }),
}))

vi.mock('../../../modules/notifications/index.js', () => ({
  dispatch: vi.fn().mockResolvedValue(undefined),
}))

// ─── Minimal in-memory Firestore fake ────────────────────────────────────────

type Doc = Record<string, any>

function makeFakeFirestore(seed: Record<string, Doc> = {}) {
  const store = new Map<string, Doc>(Object.entries(seed))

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
      collection: (sub: string) => makeCollectionRef(`${path}/${sub}`),
      set: async (data: Doc, opts?: { merge?: boolean }) => apply(path, data, !!opts?.merge),
      update: async (data: Doc) => apply(path, data),
    }
  }

  function makeCollectionRef(path: string): any {
    const filters: Array<[string, any]> = []
    const ref: any = {
      doc: (id: string) => makeDocRef(`${path}/${id}`),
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
    runTransaction: async (cb: (tx: any) => Promise<any>) =>
      cb({
        get: async (ref: any) => ref.get(),
        set: (ref: any, data: Doc) => apply(ref.path, data, false),
        update: (ref: any, data: Doc) => apply(ref.path, data),
      }),
  }
  return { db, store }
}

let fakeDb: ReturnType<typeof makeFakeFirestore>

vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: vi.fn(() => fakeDb.db),
}))

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function buildApp(uid: string): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    ;(request as unknown as { user: { uid: string; email: string } }).user = {
      uid,
      email: `${uid}@example.com`,
    }
  })
  const { orgTransferRoute } = await import('../orgTransfer.routes.js')
  const { invitesAcceptRoute } = await import('../../invitations/invitesAccept.routes.js')
  await app.register(orgTransferRoute)
  await app.register(invitesAcceptRoute)
  await app.ready()
  return app
}

const FUTURE = () => ({ __type: 'timestamp', toDate: () => new Date(Date.now() + 86_400_000) })
const PAST = () => ({ __type: 'timestamp', toDate: () => new Date(Date.now() - 86_400_000) })

/** A full organization: `owner_1` is its only org_admin, with billing already running. */
function seedFullOrg(extra: Record<string, Doc> = {}) {
  return makeFakeFirestore({
    'organizations/org1': {
      name: 'Org One',
      country: 'KG',
      isActive: true,
      createdBy: 'owner_1',
      billing: { status: 'trialing' },
      nurooPlan: 'nuroo_business',
    },
    'organizations/org1/members/owner_1': { uid: 'owner_1', role: 'org_admin', status: 'active' },
    'specialists/owner_1': { uid: 'owner_1', orgId: 'org1', role: 'org_admin' },
    'specialists/owner_1/organizations/org1': {
      orgId: 'org1',
      role: 'org_admin',
      status: 'active',
    },
    ...extra,
  })
}

/** A self-serve basic listing created in the mobile app: no members, no billing. */
function seedBasicOrg() {
  return makeFakeFirestore({
    'organizations/basic1': {
      name: 'Basic One',
      isActive: true,
      createdBy: 'owner_1',
      tier: 'basic',
      status: 'unclaimed',
    },
  })
}

async function createCode(app: FastifyInstance, orgId: string): Promise<string> {
  const res = await app.inject({ method: 'POST', url: `/orgs/${orgId}/transfer` })
  expect(res.statusCode).toBe(200)
  return res.json().transfer.code as string
}

describe('creating a transfer code', () => {
  let app: FastifyInstance

  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(async () => {
    await app?.close()
  })

  it('lets the owner create a one-time code and audits it', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('owner_1')

    const code = await createCode(app, 'org1')

    expect(code).toMatch(/^[A-Z2-9]{8}$/)
    expect(fakeDb.store.get(`invites/${code}`)).toMatchObject({
      orgId: 'org1',
      type: 'ownership_transfer',
      transferFrom: 'owner_1',
      isActive: true,
      maxUses: 1,
    })
    expect(mockWriteAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'organization.transfer_created', actorId: 'owner_1' })
    )
  })

  it('lets the creator of a basic listing (no member doc) create a code', async () => {
    fakeDb = seedBasicOrg()
    app = await buildApp('owner_1')
    await createCode(app, 'basic1')
  })

  it('refuses someone who is not the owner', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('stranger')

    const res = await app.inject({ method: 'POST', url: '/orgs/org1/transfer' })
    expect(res.statusCode).toBe(403)
  })

  it('refuses a plain specialist member', async () => {
    fakeDb = seedFullOrg({
      'organizations/org1/members/spec_1': { uid: 'spec_1', role: 'specialist', status: 'active' },
    })
    app = await buildApp('spec_1')

    const res = await app.inject({ method: 'POST', url: '/orgs/org1/transfer' })
    expect(res.statusCode).toBe(403)
  })

  it('replaces the earlier code when a new one is issued', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('owner_1')

    const first = await createCode(app, 'org1')
    const second = await createCode(app, 'org1')

    expect(fakeDb.store.get(`invites/${first}`)!.isActive).toBe(false)
    expect(fakeDb.store.get(`invites/${second}`)!.isActive).toBe(true)

    const status = await app.inject({ method: 'GET', url: '/orgs/org1/transfer' })
    expect(status.json().transfer.code).toBe(second)
  })

  it('can be cancelled', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('owner_1')
    const code = await createCode(app, 'org1')

    const res = await app.inject({ method: 'DELETE', url: '/orgs/org1/transfer' })

    expect(res.statusCode).toBe(200)
    expect(fakeDb.store.get(`invites/${code}`)!.isActive).toBe(false)
    const status = await app.inject({ method: 'GET', url: '/orgs/org1/transfer' })
    expect(status.json().transfer).toBeNull()
  })
})

describe('redeeming a transfer code', () => {
  let app: FastifyInstance

  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(async () => {
    await app?.close()
  })

  async function redeem(uid: string, code: string) {
    await app.close()
    app = await buildApp(uid)
    return app.inject({ method: 'POST', url: '/invites/accept', payload: { code } })
  }

  it('makes the redeemer org_admin and removes the previous owner', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('owner_1')
    const code = await createCode(app, 'org1')

    const res = await redeem('new_owner', code)

    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ ok: true, orgId: 'org1', role: 'org_admin' })

    expect(fakeDb.store.get('organizations/org1/members/new_owner')).toMatchObject({
      role: 'org_admin',
      status: 'active',
    })
    expect(fakeDb.store.get('organizations/org1/members/owner_1')!.status).toBe('inactive')
    expect(fakeDb.store.get('organizations/org1')).toMatchObject({
      status: 'active',
      claimedBy: 'new_owner',
      transferredFrom: 'owner_1',
      createdBy: 'new_owner',
      originalCreatedBy: 'owner_1',
    })
    expect(fakeDb.store.get('specialists/new_owner/organizations/org1')).toMatchObject({
      role: 'org_admin',
      status: 'active',
    })
    expect(fakeDb.store.get('specialists/new_owner')).toMatchObject({ orgId: 'org1' })
    // The previous owner has no other organization, so the pointer is cleared.
    expect(fakeDb.store.get('specialists/owner_1')!.orgId).toBeUndefined()
    expect(fakeDb.store.get('specialists/owner_1/organizations/org1')!.status).toBe('inactive')
    expect(mockWriteAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'organization.transfer_accepted', actorId: 'new_owner' })
    )
  })

  it('keeps existing billing on a full organization', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('owner_1')
    const code = await createCode(app, 'org1')

    await redeem('new_owner', code)

    expect(fakeDb.store.get('organizations/org1')!.billing).toEqual({ status: 'trialing' })
  })

  it('moves the previous owner to another of their organizations instead of clearing', async () => {
    fakeDb = seedFullOrg({
      'specialists/owner_1/organizations/org2': {
        orgId: 'org2',
        role: 'org_admin',
        status: 'active',
      },
    })
    app = await buildApp('owner_1')
    const code = await createCode(app, 'org1')

    await redeem('new_owner', code)

    expect(fakeDb.store.get('specialists/owner_1')).toMatchObject({
      orgId: 'org2',
      role: 'org_admin',
    })
  })

  it('transfers a basic listing: drops the basic tier and starts a trial for the new owner', async () => {
    fakeDb = seedBasicOrg()
    app = await buildApp('owner_1')
    const code = await createCode(app, 'basic1')

    const res = await redeem('new_owner', code)

    expect(res.statusCode).toBe(200)
    const org = fakeDb.store.get('organizations/basic1')!
    expect(org.tier).toBeUndefined()
    expect(org.status).toBe('active')
    expect(org.claimedBy).toBe('new_owner')
    expect(org.billing).toMatchObject({ status: 'trialing', plan: 'enterprise' })
    expect(fakeDb.store.get('organizations/basic1/members/new_owner')).toMatchObject({
      role: 'org_admin',
    })
  })

  it('cannot be used twice', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('owner_1')
    const code = await createCode(app, 'org1')

    expect((await redeem('new_owner', code)).statusCode).toBe(200)
    const second = await redeem('someone_else', code)

    expect(second.statusCode).toBe(400)
    expect(fakeDb.store.get('organizations/org1/members/someone_else')).toBeUndefined()
  })

  it('refuses the sender redeeming their own code', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('owner_1')
    const code = await createCode(app, 'org1')

    const res = await redeem('owner_1', code)

    expect(res.statusCode).toBe(400)
    expect(fakeDb.store.get('organizations/org1/members/owner_1')!.status).toBe('active')
  })

  it('refuses an expired code', async () => {
    fakeDb = seedFullOrg({
      'invites/EXPIRED1': {
        orgId: 'org1',
        role: 'org_admin',
        type: 'ownership_transfer',
        transferFrom: 'owner_1',
        isActive: true,
        maxUses: 1,
        usedCount: 0,
        expiresAt: PAST(),
      },
    })
    app = await buildApp('new_owner')

    const res = await app.inject({
      method: 'POST',
      url: '/invites/accept',
      payload: { code: 'EXPIRED1' },
    })

    expect(res.statusCode).toBe(400)
    expect(fakeDb.store.get('organizations/org1/members/new_owner')).toBeUndefined()
  })

  it('refuses a code whose sender has since lost admin rights', async () => {
    fakeDb = seedFullOrg({
      'invites/STALE123': {
        orgId: 'org1',
        role: 'org_admin',
        type: 'ownership_transfer',
        transferFrom: 'former_admin',
        isActive: true,
        maxUses: 1,
        usedCount: 0,
        expiresAt: FUTURE(),
      },
    })
    app = await buildApp('new_owner')

    const res = await app.inject({
      method: 'POST',
      url: '/invites/accept',
      payload: { code: 'STALE123' },
    })

    expect(res.statusCode).toBe(403)
    expect(fakeDb.store.get('organizations/org1/members/new_owner')).toBeUndefined()
  })
  it('does not let the previous owner back in through the creator-recovery check', async () => {
    fakeDb = seedFullOrg()
    app = await buildApp('owner_1')
    const code = await createCode(app, 'org1')
    await redeem('new_owner', code)

    const { requireOrgMember } = await import('../../../infrastructure/auth/rbac.js')
    const send = vi.fn()
    const reply = { code: vi.fn(() => ({ send })) }
    const request = {
      user: { uid: 'owner_1', claims: {} },
      log: { warn: vi.fn() },
    }
    await requireOrgMember(request as never, reply as never, 'org1')

    expect(reply.code).toHaveBeenCalledWith(403)
    expect(fakeDb.store.get('organizations/org1/members/owner_1')!.status).toBe('inactive')
  })
  describe('code issued by a platform admin for an unowned listing', () => {
    const seedUnowned = (orgExtra: Record<string, unknown> = {}) =>
      makeFakeFirestore({
        'organizations/lst1': {
          name: 'Listing',
          isActive: true,
          status: 'unclaimed',
          createdBy: null,
          ...orgExtra,
        },
        'invites/ADMINCODE': {
          orgId: 'lst1',
          role: 'org_admin',
          type: 'ownership_transfer',
          byPlatformAdmin: true,
          transferFrom: 'platform_admin_1',
          isActive: true,
          maxUses: 1,
          usedCount: 0,
          expiresAt: FUTURE(),
        },
      })

    it('makes the redeemer the owner and starts their trial', async () => {
      fakeDb = seedUnowned()
      app = await buildApp('new_owner')

      const res = await app.inject({
        method: 'POST',
        url: '/invites/accept',
        payload: { code: 'ADMINCODE' },
      })

      expect(res.statusCode).toBe(200)
      expect(fakeDb.store.get('organizations/lst1')).toMatchObject({
        status: 'active',
        claimedBy: 'new_owner',
        createdBy: 'new_owner',
        originalCreatedBy: null,
        billing: { status: 'trialing' },
      })
      expect(fakeDb.store.get('organizations/lst1/members/new_owner')).toMatchObject({
        role: 'org_admin',
      })
      // The platform admin has no membership, so nothing is written for them.
      expect(fakeDb.store.has('specialists/platform_admin_1/organizations/lst1')).toBe(false)
    })

    it('takes the listing away from a self-serve creator, who may not edit it afterwards', async () => {
      fakeDb = seedUnowned({ createdBy: 'app_creator', tier: 'basic' })
      app = await buildApp('new_owner')

      await app.inject({ method: 'POST', url: '/invites/accept', payload: { code: 'ADMINCODE' } })

      const org = fakeDb.store.get('organizations/lst1')!
      expect(org.tier).toBeUndefined()
      expect(org.createdBy).toBe('new_owner')
      expect(org.originalCreatedBy).toBe('app_creator')
    })

    it('is refused once the listing already has an owner', async () => {
      fakeDb = seedUnowned({ status: 'active' })
      app = await buildApp('new_owner')

      const res = await app.inject({
        method: 'POST',
        url: '/invites/accept',
        payload: { code: 'ADMINCODE' },
      })

      expect(res.statusCode).toBe(403)
      expect(fakeDb.store.get('organizations/lst1/members/new_owner')).toBeUndefined()
    })
  })
})
