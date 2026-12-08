/**
 * The children's archive end to end: real routes and real rules over an in-memory Firestore.
 * Leaving the roster and the groups is children.service's job and is stubbed here.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import Fastify from 'fastify'
import { resetStore, store } from '../../expenses/__tests__/fakeFirestore.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }
let canAdd = { ok: true } as { ok: boolean; error?: string }
const removed = vi.fn()
const reconnected = vi.fn()

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: async () => member,
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))
vi.mock('../../payments/planLimits.js', () => ({
  checkOrgCanAddChild: async () => canAdd,
}))
vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: () => undefined }))
const filesRemoved = vi.fn()
vi.mock('../../orgPosts/orgPosts.media.js', () => ({
  deleteMediaFiles: async (orgId: string, ids: string[]) => filesRemoved(orgId, ids),
}))
vi.mock('../../payments/invoiceEvents.js', () => ({ recordInvoiceEvent: async () => undefined }))
vi.mock('../../groups/groups.service.js', () => ({
  getSpecialistDisplayName: async () => 'Админ Центра',
}))
vi.mock('../children.service.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../children.service.js')>()
  return {
    ...real,
    // off the roster, as the real one does, and out of one group
    removeChildFromOrg: async (_db: unknown, orgId: string, childId: string) => {
      removed(childId)
      const path = `organizations/${orgId}/children/${childId}`
      const data = store.get(path) ?? {}
      store.set(path, {
        ...data,
        assigned: false,
        parentUserId: null,
        previousParentUserId: data.parentUserId ?? null,
      })
      return {
        groupsCleaned: 1,
        groups: [{ specialistId: 's1', groupId: 'g1', listed: true, parentUid: 'p1' }],
        parentUid: (data.parentUserId as string | undefined) ?? null,
      }
    },
    connectParentToOrg: async (_db: unknown, input: unknown) => reconnected(input),
  }
})

const month = new Date().toISOString().slice(0, 7)
const next = (() => {
  const d = new Date(`${month}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + 1)
  return d.toISOString().slice(0, 7)
})()
const today = new Date().toISOString().slice(0, 10)
const CHILD = 'organizations/o1/children/c1'

async function call(method: 'GET' | 'POST', url: string, payload?: unknown) {
  const app = Fastify({ logger: false })
  const { childArchiveRoute } = await import('../childArchive.routes.js')
  await app.register(childArchiveRoute)
  await app.ready()
  const res = await app.inject({ method, url, payload: payload as never })
  await app.close()
  return res
}

beforeEach(() => {
  resetStore()
  removed.mockReset()
  reconnected.mockReset()
  member = { uid: 'admin1', role: 'org_admin', branchId: null }
  canAdd = { ok: true }
  store.set(CHILD, {
    name: 'Айя',
    assigned: true,
    branchId: 'b1',
    parentUserId: 'p1',
    fee: { amount: 10000, dueDay: 10, from: '2026-01' },
  })
  store.set('users/p1', { role: 'parent' })
  store.set('specialists/s1/groups/g1', { orgId: 'o1', name: 'Солнышко' })
  store.set(`organizations/o1/invoices/fee_c1_${month}`, {
    childId: 'c1',
    status: 'overdue',
    amount: 10000,
  })
  store.set(`organizations/o1/invoices/fee_c1_${next}`, {
    childId: 'c1',
    status: 'upcoming',
    amount: 10000,
  })
})

describe('archiving a child', () => {
  it('takes the child off the roster, keeps why, and stops the months ahead', async () => {
    const res = await call('POST', '/orgs/o1/children/c1/archive', {
      reason: 'graduated',
      leftOn: today,
      note: 'в школу',
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ ok: true, childId: 'c1', canceledCharges: 1, debt: 10000 })
    expect(removed).toHaveBeenCalledWith('c1')

    const child = store.get(CHILD)!
    expect(child.assigned).toBe(false)
    expect(child.archived).toMatchObject({
      reason: 'graduated',
      leftOn: today,
      note: 'в школу',
      by: 'admin1',
      parentUserId: 'p1',
    })
    // the parent keeps this centre in their history
    expect(store.get('users/p1/pastCentres/o1')).toMatchObject({ orgId: 'o1', childIds: ['c1'] })
    // this month is still owed; the next one is taken back
    expect(store.get(`organizations/o1/invoices/fee_c1_${month}`)!.status).toBe('overdue')
    expect(store.get(`organizations/o1/invoices/fee_c1_${next}`)).toMatchObject({
      status: 'canceled',
      canceledReason: 'child_archived',
    })
  })

  it('refuses a child already in the archive', async () => {
    store.set(CHILD, { ...store.get(CHILD)!, assigned: false, archived: { reason: 'other' } })
    const res = await call('POST', '/orgs/o1/children/c1/archive', {
      reason: 'other',
      leftOn: today,
    })
    expect(res.statusCode).toBe(409)
    expect(removed).not.toHaveBeenCalled()
  })

  it('refuses a missing reason or a day to come', async () => {
    expect((await call('POST', '/orgs/o1/children/c1/archive', { leftOn: today })).statusCode).toBe(
      400
    )
    const res = await call('POST', '/orgs/o1/children/c1/archive', {
      reason: 'other',
      leftOn: '2999-01-01',
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('FUTURE_DATE')
  })

  it('is for administrators only', async () => {
    member = { uid: 's1', role: 'specialist' }
    const res = await call('POST', '/orgs/o1/children/c1/archive', {
      reason: 'other',
      leftOn: today,
    })
    expect(res.statusCode).toBe(403)
  })

  it('does not reach a child of another branch', async () => {
    member = { uid: 'admin2', role: 'org_admin', branchId: 'b2' }
    const res = await call('POST', '/orgs/o1/children/c1/archive', {
      reason: 'other',
      leftOn: today,
    })
    expect(res.statusCode).toBe(404)
  })
})

describe('the archive list', () => {
  it('shows who left, why, who archived, the parent and what is still owed', async () => {
    store.set('orgParents/o1/parents/p1', { fullName: 'Мама Айи', phone: '+996700000001' })
    await call('POST', '/orgs/o1/children/c1/archive', { reason: 'stopped', leftOn: today })
    store.set('organizations/o1/children/demo', { assigned: false, isDemo: true, removedAt: {} })
    store.set('organizations/o1/children/c2', { name: 'Бек', assigned: true })

    const res = await call('GET', '/orgs/o1/children/archived')
    expect(res.statusCode).toBe(200)
    const { children } = res.json()
    expect(children).toHaveLength(1)
    expect(children[0]).toMatchObject({
      childId: 'c1',
      name: 'Айя',
      reason: 'stopped',
      leftOn: today,
      archivedByName: 'Админ Центра',
      debt: 10000,
      parent: { uid: 'p1', name: 'Мама Айи', phone: '+996700000001', whatsapp: null },
    })
  })

  it('loads a long archive (more children than one query may ask about at once)', async () => {
    for (let i = 0; i < 15; i++) {
      store.set(`organizations/o1/children/old${i}`, {
        name: `Ребёнок ${i}`,
        assigned: false,
        removedAt: { toDate: () => new Date('2026-09-01T10:00:00Z') },
      })
    }
    store.set('organizations/o1/invoices/old3_debt', {
      childId: 'old3',
      status: 'overdue',
      amount: 5000,
    })

    const res = await call('GET', '/orgs/o1/children/archived')
    expect(res.statusCode).toBe(200)
    const { children } = res.json()
    expect(children).toHaveLength(15)
    expect(children.find((c: { childId: string }) => c.childId === 'old3').debt).toBe(5000)
  })

  it('shows a branch administrator only their branch', async () => {
    await call('POST', '/orgs/o1/children/c1/archive', { reason: 'stopped', leftOn: today })
    member = { uid: 'admin2', role: 'org_admin', branchId: 'b2' }
    const res = await call('GET', '/orgs/o1/children/archived')
    expect(res.json().children).toEqual([])
  })
})

describe('restoring a child', () => {
  beforeEach(async () => {
    await call('POST', '/orgs/o1/children/c1/archive', { reason: 'stopped', leftOn: today })
  })

  it('puts the child back with its parent, its group, and a plan from this month', async () => {
    const res = await call('POST', '/orgs/o1/children/c1/restore')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      ok: true,
      childId: 'c1',
      parentReconnected: true,
      groupsRestored: 1,
    })
    const child = store.get(CHILD)!
    expect(child).toMatchObject({
      assigned: true,
      parentUserId: 'p1',
      restoredBy: 'admin1',
      'fee.from': month,
    })
    expect(reconnected).toHaveBeenCalledWith({ orgId: 'o1', parentUid: 'p1', source: 'restore' })
    // no longer part of the parent's past
    expect(store.has('users/p1/pastCentres/o1')).toBe(false)
    // back in its group
    expect(store.get('specialists/s1/groups/g1/roster/c1')).toMatchObject({ childId: 'c1' })
  })

  it('does not put the child into a group of another centre', async () => {
    store.set('specialists/s1/groups/g1', { orgId: 'o2', name: 'Чужая' })
    const res = await call('POST', '/orgs/o1/children/c1/restore')
    expect(res.json().groupsRestored).toBe(0)
    expect(store.has('specialists/s1/groups/g1/roster/c1')).toBe(false)
  })

  it('leaves the parent out when their account is gone', async () => {
    store.delete('users/p1')
    const res = await call('POST', '/orgs/o1/children/c1/restore')
    expect(res.json().parentReconnected).toBe(false)
    expect(reconnected).not.toHaveBeenCalled()
  })

  it('waits for room on the plan', async () => {
    canAdd = { ok: false, error: 'limit' }
    const res = await call('POST', '/orgs/o1/children/c1/restore')
    expect(res.statusCode).toBe(403)
    expect(res.json()).toMatchObject({ code: 'PLAN_LIMIT', upgradeRequired: true })
    expect(store.get(CHILD)!.assigned).toBe(false)
  })

  it('refuses a child on the roster', async () => {
    await call('POST', '/orgs/o1/children/c1/restore')
    const res = await call('POST', '/orgs/o1/children/c1/restore')
    expect(res.statusCode).toBe(409)
  })
})

describe('deleting children from the archive', () => {
  const OLD = 'organizations/o1/children/old'
  const archivedChild = (extra: Record<string, unknown> = {}) => ({
    name: 'Тимур',
    assigned: false,
    branchId: 'b1',
    parentUserId: null,
    archived: { reason: 'graduated', leftOn: '2026-09-01', parentUserId: 'p9' },
    ...extra,
  })
  const del = (childIds: string[]) =>
    call('POST', '/orgs/o1/children/archived/delete', { childIds })

  beforeEach(() => {
    filesRemoved.mockReset()
    store.set(OLD, archivedChild())
    store.set(`${OLD}/specialistNotes/n1`, { text: 'заметка' })
    store.set(`${OLD}/diagnostics/d1`, { score: 3 })
    store.set('organizations/o1/attendance/a1', { childId: 'old', status: 'present' })
    store.set('organizations/o1/attendance/a2', { childId: 'c1', status: 'present' })
    store.set('organizations/o1/aiReports/r1', { childId: 'old' })
    store.set('organizations/o1/invoices/paid1', { childId: 'old', status: 'paid', amount: 5000 })
    store.set('organizations/o1/posts/private', {
      type: 'child_update',
      audience: { type: 'child', childId: 'old' },
      media: [{ id: 'm1' }],
      deletedAt: null,
    })
    store.set('organizations/o1/posts/other', {
      type: 'child_update',
      audience: { type: 'child', childId: 'c1' },
      media: [],
      deletedAt: null,
    })
    store.set('users/p9/pastCentres/o1', { orgId: 'o1', childIds: ['old'] })
  })

  it("removes the child and its records, keeps the money with the child's name", async () => {
    const res = await del(['old'])
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ deleted: ['old'], notDeleted: [] })

    expect(store.has(OLD)).toBe(false)
    expect(store.has(`${OLD}/specialistNotes/n1`)).toBe(false)
    expect(store.has(`${OLD}/diagnostics/d1`)).toBe(false)
    expect(store.has('organizations/o1/attendance/a1')).toBe(false)
    expect(store.has('organizations/o1/aiReports/r1')).toBe(false)
    // another child's records are untouched
    expect(store.has('organizations/o1/attendance/a2')).toBe(true)
    expect(store.get('organizations/o1/posts/other')?.deletedAt).toBeNull()

    expect(store.get('organizations/o1/invoices/paid1')).toMatchObject({
      amount: 5000,
      childName: 'Тимур',
      childDeleted: true,
    })
    expect(store.get('organizations/o1/posts/private')?.deletedAt).toBeTruthy()
    expect(filesRemoved).toHaveBeenCalledWith('o1', ['m1'])
    // the parent no longer sees this centre in their history
    expect(store.has('users/p9/pastCentres/o1')).toBe(false)
  })

  it('a child the centre added itself goes entirely, its own record included', async () => {
    store.set(OLD, archivedChild({ archived: { reason: 'graduated', leftOn: '2026-09-01' } }))
    store.set('children/old', { name: 'Тимур', orgId: 'o1', diagnosis: 'ЗРР' })
    store.set('children/old/specialistNotes/n1', { orgId: 'o1', text: 'заметка' })
    store.set('children/old/tasks/t1', { createdBy: 'admin1', status: 'pending' })

    expect((await del(['old'])).json().deleted).toEqual(['old'])
    expect(store.has('children/old')).toBe(false)
    expect(store.has('children/old/specialistNotes/n1')).toBe(false)
    expect(store.has('children/old/tasks/t1')).toBe(false)
  })

  it("a parent's child stays theirs: only what this centre wrote is taken out", async () => {
    store.set('organizations/o1/members/admin1', { role: 'org_admin' })
    store.set('children/old', {
      name: 'Тимур',
      orgId: 'o1',
      diagnosis: 'ЗРР',
      therapyGoals: 'речь',
      internalCode: 'A-17',
    })
    store.set('children/old/specialistNotes/ours', { orgId: 'o1', text: 'наша' })
    store.set('children/old/specialistNotes/theirs', { orgId: 'o2', text: 'другого центра' })
    store.set('children/old/tasks/given', { createdBy: 'admin1', status: 'pending' })
    store.set('children/old/tasks/done', { createdBy: 'admin1', status: 'completed' })
    store.set('children/old/tasks/own', { createdBy: 'p9', status: 'pending' })

    expect((await del(['old'])).json().deleted).toEqual(['old'])
    const own = store.get('children/old')
    expect(own).toMatchObject({ name: 'Тимур', diagnosis: 'ЗРР' })
    expect(own).not.toHaveProperty('therapyGoals')
    expect(own).not.toHaveProperty('internalCode')
    expect(store.has('children/old/specialistNotes/ours')).toBe(false)
    expect(store.has('children/old/specialistNotes/theirs')).toBe(true)
    expect(store.has('children/old/tasks/given')).toBe(false)
    expect(store.has('children/old/tasks/done')).toBe(true)
    expect(store.has('children/old/tasks/own')).toBe(true)
  })

  it('deletes the ones it may and says why it left the others', async () => {
    store.set('organizations/o1/children/owes', archivedChild())
    store.set('organizations/o1/invoices/due', { childId: 'owes', status: 'overdue', amount: 3000 })

    const res = await del(['old', 'owes', 'c1', 'nope'])
    expect(res.json()).toEqual({
      deleted: ['old'],
      notDeleted: [
        { childId: 'owes', reason: 'debt', debt: 3000 },
        { childId: 'c1', reason: 'not_archived' },
        { childId: 'nope', reason: 'not_found' },
      ],
    })
    expect(store.has('organizations/o1/children/owes')).toBe(true)
    expect(store.has(CHILD)).toBe(true)
  })

  it("a branch administrator cannot delete another branch's child", async () => {
    member = { uid: 'admin2', role: 'org_admin', branchId: 'b2' }
    expect((await del(['old'])).json().notDeleted).toEqual([
      { childId: 'old', reason: 'not_found' },
    ])
    expect(store.has(OLD)).toBe(true)
  })

  it('is for administrators only', async () => {
    member = { uid: 's1', role: 'specialist', branchId: null }
    expect((await del(['old'])).statusCode).toBe(403)
    expect(store.has(OLD)).toBe(true)
  })

  it('takes a reasonable list of ids, not an empty one', async () => {
    expect((await del([])).statusCode).toBe(400)
    expect((await del(['../x'])).statusCode).toBe(400)
  })
})
