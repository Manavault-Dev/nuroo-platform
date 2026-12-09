/**
 * The organization-wide parent join link, end to end through the real routes and
 * the real membership check, on a small in-memory Firestore.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

// ── In-memory Firestore ──────────────────────────────────────────────────────
type Doc = Record<string, unknown>
const store = new Map<string, Doc>()
let autoId = 0

const stamp = () => ({ toDate: () => new Date('2026-11-30T12:00:00Z') })

function snapshot(path: string) {
  const data = store.get(path)
  return {
    id: path.split('/').pop()!,
    exists: data !== undefined,
    data: () => (data ? { ...data } : undefined),
    ref: docRef(path),
  }
}

function docRef(path: string) {
  return {
    id: path.split('/').pop()!,
    path,
    get: async () => snapshot(path),
    set: async (data: Doc, options?: { merge?: boolean }) => {
      store.set(path, options?.merge ? { ...(store.get(path) ?? {}), ...data } : { ...data })
    },
    update: async (data: Doc) => {
      if (!store.has(path)) throw new Error(`No document to update: ${path}`)
      store.set(path, { ...store.get(path)!, ...data })
    },
  }
}

function listChildren(path: string) {
  return [...store.keys()].filter(
    (key) => key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/')
  )
}

function query(path: string, filters: Array<[string, unknown]> = []) {
  return {
    where: (field: string, _op: string, value: unknown) =>
      query(path, [...filters, [field, value]]),
    get: async () => {
      const docs = listChildren(path)
        .map(snapshot)
        .filter((d) => filters.every(([f, v]) => d.data()?.[f] === v))
      return { docs, size: docs.length, empty: docs.length === 0 }
    },
  }
}

const fakeDb = {
  doc: docRef,
  collection: (path: string) => ({
    ...query(path),
    doc: (id?: string) => docRef(`${path}/${id ?? `auto${++autoId}`}`),
  }),
  runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => {
    const writes: Array<Promise<void>> = []
    const tx = {
      get: (ref: { get: () => Promise<unknown> }) => ref.get(),
      update: (ref: { update: (d: Doc) => Promise<void> }, data: Doc) => {
        writes.push(ref.update(data))
      },
    }
    const result = await fn(tx)
    await Promise.all(writes)
    return result
  },
}

vi.mock('firebase-admin', () => ({
  default: { firestore: { Timestamp: { now: () => stamp(), fromDate: () => stamp() } } },
}))
vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => fakeDb }))
vi.mock('../../../modules/notifications/index.js', () => ({ dispatchToMany: vi.fn() }))
const checkOrgCanAddChild = vi.fn()
vi.mock('../../payments/planLimits.js', () => ({
  checkOrgCanAddChild: (...args: unknown[]) => checkOrgCanAddChild(...args),
}))

import { dispatchToMany } from '../../../modules/notifications/index.js'
import { orgJoinLinkRoute } from '../orgJoinLink.routes.js'

const notify = dispatchToMany as unknown as ReturnType<typeof vi.fn>

async function appFor(user: { uid: string; email?: string } | null): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    ;(request as unknown as { user: unknown }).user = user ? { ...user, claims: {} } : undefined
  })
  await app.register(orgJoinLinkRoute)
  await app.ready()
  return app
}

const member = (uid: string, role: 'org_admin' | 'specialist') =>
  store.set(`organizations/o1/members/${uid}`, { uid, role, status: 'active' })

function seedOrg() {
  store.clear()
  store.set('organizations/o1', {
    name: 'AlphaKids',
    isActive: true,
    logoUrl: 'https://img/logo.png',
  })
  member('admin1', 'org_admin')
  member('spec1', 'specialist')
}

function seedRosterChild(id: string, name: string, dob: string | null, parentUserId?: string) {
  store.set(`organizations/o1/children/${id}`, {
    assigned: true,
    childId: id,
    name,
    ...(parentUserId ? { parentUserId } : {}),
  })
  store.set(`children/${id}`, { name, dateOfBirth: dob })
}

/** Creates the link as the admin and returns its code. */
async function createLink(requireApproval = false): Promise<string> {
  const admin = await appFor({ uid: 'admin1' })
  const created = await admin.inject({ method: 'POST', url: '/orgs/o1/parent-join-link' })
  const code = created.json().link.code as string
  if (requireApproval) {
    await admin.inject({
      method: 'PATCH',
      url: '/orgs/o1/parent-join-link',
      payload: { requireApproval: true },
    })
  }
  await admin.close()
  return code
}

const join = async (
  user: { uid: string; email?: string } | null,
  code: string,
  payload: Record<string, unknown>
) => {
  const app = await appFor(user)
  const res = await app.inject({ method: 'POST', url: `/join-links/${code}/join`, payload })
  await app.close()
  return res
}

const AIDANA = { childFirstName: 'Айдана', childLastName: 'Бекова', dateOfBirth: '2018-05-04' }
const requestDocs = () =>
  listChildren('organizations/o1/joinRequests').map((p) => ({
    id: p.split('/').pop()!,
    ...store.get(p)!,
  }))
const childRecords = () => listChildren('children')

describe('parent join link', () => {
  beforeEach(() => {
    seedOrg()
    notify.mockReset().mockResolvedValue(undefined)
    checkOrgCanAddChild.mockReset().mockResolvedValue({ ok: true })
  })

  describe('public lookup', () => {
    it('shows only the organization name and logo', async () => {
      const code = await createLink()
      const app = await appFor(null)

      const res = await app.inject({ method: 'GET', url: `/join-links/${code.toLowerCase()}` })
      await app.close()

      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({
        ok: true,
        orgName: 'AlphaKids',
        logoUrl: 'https://img/logo.png',
      })
    })

    it('answers the same 404 for an unknown, switched-off or replaced link', async () => {
      const code = await createLink()
      const admin = await appFor({ uid: 'admin1' })
      const app = await appFor(null)

      const unknown = await app.inject({ method: 'GET', url: '/join-links/NOPE000000' })
      await admin.inject({
        method: 'PATCH',
        url: '/orgs/o1/parent-join-link',
        payload: { enabled: false },
      })
      const off = await app.inject({ method: 'GET', url: `/join-links/${code}` })
      await admin.close()
      await app.close()

      expect(unknown.statusCode).toBe(404)
      expect(off.statusCode).toBe(404)
      expect(off.json()).toEqual(unknown.json())
    })
  })

  describe('a parent joins', () => {
    it('gets a new child record and is connected when the organization has no list yet', async () => {
      const code = await createLink()

      const res = await join({ uid: 'p1', email: 'mama@x.kg' }, code, AIDANA)

      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({
        ok: true,
        status: 'connected',
        orgId: 'o1',
        orgName: 'AlphaKids',
      })
      const childId = res.json().childId as string
      expect(store.get(`children/${childId}`)).toMatchObject({
        name: 'Айдана Бекова',
        dateOfBirth: '2018-05-04',
        orgId: 'o1',
      })
      expect(store.get(`organizations/o1/children/${childId}`)).toMatchObject({
        parentUserId: 'p1',
      })
      expect(requestDocs()).toHaveLength(1)
      expect(requestDocs()[0]).toMatchObject({
        status: 'approved',
        autoApproved: true,
        parentUid: 'p1',
      })
      expect(notify).not.toHaveBeenCalled()
    })

    it('is linked to the child the organization already added instead of creating a duplicate', async () => {
      const code = await createLink()
      seedRosterChild('c1', 'Айдана Бекова', '2018-05-04')

      const res = await join({ uid: 'p1' }, code, { ...AIDANA, childLastName: 'Бекова' })

      expect(res.json()).toMatchObject({ status: 'connected', childId: 'c1' })
      expect(store.get('organizations/o1/children/c1')).toMatchObject({ parentUserId: 'p1' })
      expect(childRecords()).toEqual(['children/c1'])
    })

    it('fills in a missing date of birth on the existing child', async () => {
      const code = await createLink()
      seedRosterChild('c1', 'Айдана Бекова', null)

      await join({ uid: 'p1' }, code, AIDANA)

      expect(store.get('children/c1')).toMatchObject({ dateOfBirth: '2018-05-04' })
    })

    it('asks a person when two children fit, tells the staff and connects nobody', async () => {
      const code = await createLink()
      seedRosterChild('c1', 'Айдана Бекова', '2018-05-04')
      seedRosterChild('c2', 'Бекова Айдана', '2018-05-04')

      const res = await join({ uid: 'p1' }, code, AIDANA)

      expect(res.json()).toMatchObject({ status: 'pending' })
      expect(store.get('organizations/o1/children/c1')).not.toHaveProperty('parentUserId')
      expect(requestDocs()[0]).toMatchObject({ status: 'pending', reason: 'ambiguous_match' })
      expect(notify).toHaveBeenCalledTimes(1)
      const [targets, payload] = notify.mock.calls[0]
      expect(targets.sort()).toEqual(['admin1', 'spec1'])
      expect(payload).toMatchObject({ type: 'join_request', orgId: 'o1' })
      // the notification carries no names
      expect(JSON.stringify(payload)).not.toContain('Айдана')
    })

    it('puts every parent in the inbox when the organization confirms by hand', async () => {
      const code = await createLink(true)
      seedRosterChild('c1', 'Айдана Бекова', '2018-05-04')

      const res = await join({ uid: 'p1' }, code, AIDANA)

      expect(res.json()).toMatchObject({ status: 'pending' })
      expect(store.get('organizations/o1/children/c1')).not.toHaveProperty('parentUserId')
      expect(requestDocs()[0]).toMatchObject({
        reason: 'approval_required',
        suggestedChildId: 'c1',
      })
    })

    it('flags a child who already has a parent instead of duplicating it', async () => {
      const code = await createLink()
      seedRosterChild('c1', 'Айдана Бекова', '2018-05-04', 'mama')

      const res = await join({ uid: 'papa' }, code, AIDANA)

      expect(res.json()).toMatchObject({ status: 'pending' })
      expect(requestDocs()[0]).toMatchObject({ reason: 'already_connected' })
      expect(childRecords()).toEqual(['children/c1'])
    })

    it('puts the parent in the inbox, not an error, when the plan has no room for a new child', async () => {
      const code = await createLink()
      checkOrgCanAddChild.mockResolvedValue({ ok: false, error: 'limit' })

      const res = await join({ uid: 'p1' }, code, AIDANA)

      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({ status: 'pending' })
      expect(requestDocs()[0]).toMatchObject({ reason: 'limit_reached' })
      expect(childRecords()).toEqual([])
    })

    it('does not pile up requests when the parent presses the button twice', async () => {
      const code = await createLink(true)

      await join({ uid: 'p1' }, code, AIDANA)
      const again = await join({ uid: 'p1' }, code, AIDANA)

      expect(again.json()).toMatchObject({ status: 'pending' })
      expect(requestDocs()).toHaveLength(1)
      expect(notify).toHaveBeenCalledTimes(1)
    })

    it('does not create a second child when a connected parent opens the link again', async () => {
      const code = await createLink()

      const first = await join({ uid: 'p1' }, code, AIDANA)
      const again = await join({ uid: 'p1' }, code, AIDANA)

      expect(again.json()).toMatchObject({ status: 'connected', childId: first.json().childId })
      expect(childRecords()).toHaveLength(1)
      expect(requestDocs()).toHaveLength(1)
    })

    it('lets one parent add a second child with a different name', async () => {
      const code = await createLink()

      await join({ uid: 'p1' }, code, AIDANA)
      await join({ uid: 'p1' }, code, { childFirstName: 'Тимур', dateOfBirth: '2020-01-02' })

      expect(childRecords()).toHaveLength(2)
    })

    it('asks about a second child while the first one still waits for approval', async () => {
      const code = await createLink(true)

      await join({ uid: 'p1' }, code, AIDANA)
      const second = await join({ uid: 'p1' }, code, {
        childFirstName: 'Тимур',
        dateOfBirth: '2020-01-02',
      })

      expect(second.json()).toMatchObject({ status: 'pending' })
      expect(requestDocs()).toEqual([
        expect.objectContaining({ childFirstName: 'Айдана', status: 'pending' }),
        expect.objectContaining({ childFirstName: 'Тимур', status: 'pending' }),
      ])
    })

    it.each([
      ['no name', { ...AIDANA, childFirstName: '  ' }],
      ['no date of birth', { childFirstName: 'Айдана' }],
      ['a date that does not exist', { ...AIDANA, dateOfBirth: '2018-02-30' }],
      ['a birth date in the future', { ...AIDANA, dateOfBirth: '2999-01-01' }],
      ['a birth date that is an adult', { ...AIDANA, dateOfBirth: '1980-01-01' }],
    ])('refuses %s', async (_label, payload) => {
      const code = await createLink()

      const res = await join({ uid: 'p1' }, code, payload)

      expect(res.statusCode).toBe(400)
      expect(childRecords()).toEqual([])
    })

    it('needs a signed-in parent', async () => {
      const code = await createLink()

      expect((await join(null, code, AIDANA)).statusCode).toBe(401)
    })

    it('refuses a link that is off or unknown', async () => {
      const code = await createLink()
      const admin = await appFor({ uid: 'admin1' })
      await admin.inject({
        method: 'PATCH',
        url: '/orgs/o1/parent-join-link',
        payload: { enabled: false },
      })
      await admin.close()

      expect((await join({ uid: 'p1' }, code, AIDANA)).statusCode).toBe(404)
      expect((await join({ uid: 'p1' }, 'NOPE000000', AIDANA)).statusCode).toBe(404)
    })
  })

  describe('managing the link', () => {
    let app: FastifyInstance
    afterEach(async () => app?.close())

    it('creates one link and keeps returning the same one', async () => {
      app = await appFor({ uid: 'spec1' })

      const first = (await app.inject({ method: 'POST', url: '/orgs/o1/parent-join-link' })).json()
      const second = (await app.inject({ method: 'POST', url: '/orgs/o1/parent-join-link' })).json()
      const read = (await app.inject({ method: 'GET', url: '/orgs/o1/parent-join-link' })).json()

      expect(first.link.url).toBe(`https://usenuroo.com/join/org/${first.link.code}`)
      expect(second.link.code).toBe(first.link.code)
      expect(read.link).toMatchObject({ enabled: true, requireApproval: false })
      expect(read.pendingCount).toBe(0)
    })

    it('reports no link before one is created', async () => {
      app = await appFor({ uid: 'spec1' })

      expect(
        (await app.inject({ method: 'GET', url: '/orgs/o1/parent-join-link' })).json().link
      ).toBeNull()
    })

    it('replaces the link so the old one stops working', async () => {
      const oldCode = await createLink()
      app = await appFor({ uid: 'admin1' })

      const rotated = (
        await app.inject({ method: 'POST', url: '/orgs/o1/parent-join-link/rotate' })
      ).json()
      const oldLookup = await app.inject({ method: 'GET', url: `/join-links/${oldCode}` })
      const newLookup = await app.inject({ method: 'GET', url: `/join-links/${rotated.link.code}` })

      expect(rotated.link.code).not.toBe(oldCode)
      expect(oldLookup.statusCode).toBe(404)
      expect(newLookup.statusCode).toBe(200)
    })

    it('keeps the confirm-by-hand setting when the link is replaced', async () => {
      await createLink(true)
      app = await appFor({ uid: 'admin1' })

      const rotated = (
        await app.inject({ method: 'POST', url: '/orgs/o1/parent-join-link/rotate' })
      ).json()

      expect(rotated.link.requireApproval).toBe(true)
    })

    it('lets only admins replace the link or change its settings', async () => {
      await createLink()
      app = await appFor({ uid: 'spec1' })

      const rotate = await app.inject({ method: 'POST', url: '/orgs/o1/parent-join-link/rotate' })
      const patch = await app.inject({
        method: 'PATCH',
        url: '/orgs/o1/parent-join-link',
        payload: { enabled: false },
      })

      expect(rotate.statusCode).toBe(403)
      expect(patch.statusCode).toBe(403)
    })

    it('keeps outsiders out', async () => {
      app = await appFor({ uid: 'stranger' })

      expect(
        (await app.inject({ method: 'GET', url: '/orgs/o1/parent-join-link' })).statusCode
      ).toBe(403)
      expect((await app.inject({ method: 'GET', url: '/orgs/o1/join-requests' })).statusCode).toBe(
        403
      )
    })
  })

  describe('the inbox', () => {
    async function pendingRequest(): Promise<string> {
      const code = await createLink(true)
      seedRosterChild('c1', 'Айдана Бекова', '2018-05-04')
      await join({ uid: 'p1', email: 'mama@x.kg' }, code, { ...AIDANA, parentName: 'Айгуль' })
      notify.mockClear()
      return requestDocs()[0].id
    }
    let app: FastifyInstance
    afterEach(async () => app?.close())

    it('lists who is waiting, with the suggested child and the count', async () => {
      await pendingRequest()
      app = await appFor({ uid: 'spec1' })

      const { requests } = (
        await app.inject({ method: 'GET', url: '/orgs/o1/join-requests' })
      ).json()
      const link = (await app.inject({ method: 'GET', url: '/orgs/o1/parent-join-link' })).json()

      expect(requests).toHaveLength(1)
      expect(requests[0]).toMatchObject({
        parentName: 'Айгуль',
        parentEmail: 'mama@x.kg',
        childName: 'Айдана Бекова',
        dateOfBirth: '2018-05-04',
        reason: 'approval_required',
        suggestedChild: { id: 'c1', name: 'Айдана Бекова' },
      })
      expect(link.pendingCount).toBe(1)
    })

    it('approves by linking the parent to the existing child, and tells the parent', async () => {
      const id = await pendingRequest()
      app = await appFor({ uid: 'spec1' })

      const res = await app.inject({
        method: 'POST',
        url: `/orgs/o1/join-requests/${id}/approve`,
        payload: { childId: 'c1' },
      })

      expect(res.statusCode).toBe(200)
      expect(store.get('organizations/o1/children/c1')).toMatchObject({ parentUserId: 'p1' })
      expect(store.get(`organizations/o1/joinRequests/${id}`)).toMatchObject({
        status: 'approved',
        decidedBy: 'spec1',
        resultChildId: 'c1',
      })
      expect(notify).toHaveBeenCalledTimes(1)
      expect(notify.mock.calls[0][0]).toEqual(['p1'])
      expect(notify.mock.calls[0][1]).toMatchObject({ type: 'join_decided', role: 'parent' })
    })

    it('approves by creating the child when none is picked', async () => {
      const id = await pendingRequest()
      app = await appFor({ uid: 'admin1' })

      const res = await app.inject({
        method: 'POST',
        url: `/orgs/o1/join-requests/${id}/approve`,
        payload: {},
      })

      const childId = res.json().childId as string
      expect(childId).not.toBe('c1')
      expect(store.get(`children/${childId}`)).toMatchObject({
        name: 'Айдана Бекова',
        dateOfBirth: '2018-05-04',
      })
      expect(store.get(`organizations/o1/children/${childId}`)).toMatchObject({
        parentUserId: 'p1',
      })
    })

    it('refuses to create a child when the plan is full, and leaves the request open', async () => {
      const id = await pendingRequest()
      checkOrgCanAddChild.mockResolvedValue({ ok: false, error: 'You reached the limit' })
      app = await appFor({ uid: 'admin1' })

      const res = await app.inject({
        method: 'POST',
        url: `/orgs/o1/join-requests/${id}/approve`,
        payload: {},
      })

      expect(res.statusCode).toBe(403)
      expect(res.json()).toMatchObject({ upgradeRequired: true })
      expect(store.get(`organizations/o1/joinRequests/${id}`)).toMatchObject({ status: 'pending' })
    })

    it('does not link a child that somebody else has taken in the meantime', async () => {
      const id = await pendingRequest()
      store.set('organizations/o1/children/c1', {
        ...store.get('organizations/o1/children/c1')!,
        parentUserId: 'other',
      })
      app = await appFor({ uid: 'spec1' })

      const res = await app.inject({
        method: 'POST',
        url: `/orgs/o1/join-requests/${id}/approve`,
        payload: { childId: 'c1' },
      })

      expect(res.statusCode).toBe(409)
      expect(store.get('organizations/o1/children/c1')).toMatchObject({ parentUserId: 'other' })
    })

    it('rejects, tells the parent, and cannot be decided twice', async () => {
      const id = await pendingRequest()
      app = await appFor({ uid: 'spec1' })

      const rejected = await app.inject({
        method: 'POST',
        url: `/orgs/o1/join-requests/${id}/reject`,
      })
      const again = await app.inject({
        method: 'POST',
        url: `/orgs/o1/join-requests/${id}/approve`,
        payload: {},
      })

      expect(rejected.statusCode).toBe(200)
      expect(store.get(`organizations/o1/joinRequests/${id}`)).toMatchObject({ status: 'rejected' })
      expect(store.get('organizations/o1/children/c1')).not.toHaveProperty('parentUserId')
      expect(notify.mock.calls[0][1]).toMatchObject({ type: 'join_decided' })
      expect(again.statusCode).toBe(409)
    })

    it('answers 404 for a request that does not exist', async () => {
      await pendingRequest()
      app = await appFor({ uid: 'spec1' })

      const res = await app.inject({ method: 'POST', url: '/orgs/o1/join-requests/nope/reject' })

      expect(res.statusCode).toBe(404)
    })
  })
})
