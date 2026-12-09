/**
 * A child on vacation: the months it covers are not charged, and the board says why. Real routes
 * and rules over an in-memory Firestore. Today is fixed at 5 December 2026.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from '../../../expenses/__tests__/fakeFirestore.js'
import { coversMonth, onVacation, touchesMonth, vacationSchema } from '../vacation.js'
import type { BoardRow } from '../paymentBoard.js'

type Member = { uid: string; role: string; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }

vi.mock('../../../../infrastructure/auth/rbac.js', () => ({
  requireOrgAdmin: async () => member,
  requireOrgMember: async () => member,
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))
vi.mock('../../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})
const audit = vi.fn()
vi.mock('../../../../infrastructure/audit/audit.js', () => ({
  writeAudit: (o: unknown) => audit(o),
}))

describe('the rules of a vacation', () => {
  const v = { from: '2026-12-10', to: '2026-12-20', note: null, reason: 'vacation' as const }
  it('is away on the days from first to last, inclusive', () => {
    expect(onVacation(v, '2026-12-09')).toBe(false)
    expect(onVacation(v, '2026-12-10')).toBe(true)
    expect(onVacation(v, '2026-12-20')).toBe(true)
    expect(onVacation(v, '2026-12-21')).toBe(false)
    expect(onVacation({ ...v, to: null }, '2030-01-01')).toBe(true)
    expect(onVacation(null, '2026-12-10')).toBe(false)
  })

  it('covers a month only when it spans the whole of it', () => {
    expect(
      coversMonth(
        { from: '2026-12-01', to: '2026-12-31', note: null, reason: 'vacation' },
        '2026-12'
      )
    ).toBe(true)
    expect(
      coversMonth(
        { from: '2026-12-02', to: '2026-12-31', note: null, reason: 'vacation' },
        '2026-12'
      )
    ).toBe(false)
    expect(
      coversMonth(
        { from: '2026-12-01', to: '2026-12-30', note: null, reason: 'vacation' },
        '2026-12'
      )
    ).toBe(false)
    expect(
      coversMonth({ from: '2026-11-15', to: null, note: null, reason: 'vacation' }, '2026-12')
    ).toBe(true)
    expect(
      coversMonth({ from: '2026-11-15', to: null, note: null, reason: 'vacation' }, '2026-11')
    ).toBe(false)
  })

  it('touches a month when any day of it is away', () => {
    expect(touchesMonth(v, '2026-12')).toBe(true)
    expect(touchesMonth(v, '2026-11')).toBe(false)
    expect(touchesMonth(v, '2027-01')).toBe(false)
  })

  it('is checked: real days, and the end not before the start', () => {
    expect(vacationSchema.safeParse({ from: '2026-12-10', to: null }).success).toBe(true)
    expect(vacationSchema.safeParse({ from: '2026-12-10', to: '2026-12-09' }).success).toBe(false)
    expect(vacationSchema.safeParse({ from: '10.12.2026', to: null }).success).toBe(false)
    expect(vacationSchema.safeParse({ from: '2026-12-10' }).success).toBe(false)
  })

  it('has a reason that is only a label, and a holiday by default', () => {
    expect(vacationSchema.parse({ from: '2026-12-10', to: null }).reason).toBe('vacation')
    expect(vacationSchema.parse({ from: '2026-12-10', to: null, reason: 'freeze' }).reason).toBe(
      'freeze'
    )
    expect(
      vacationSchema.safeParse({ from: '2026-12-10', to: null, reason: 'bored' }).success
    ).toBe(false)
  })

  it('wants a last day for an illness, which ends, but not for a holiday or a freeze', () => {
    const sick = { from: '2026-12-10', reason: 'sick' }
    expect(vacationSchema.safeParse({ ...sick, to: null }).success).toBe(false)
    expect(vacationSchema.safeParse({ ...sick, to: '2026-12-14' }).success).toBe(true)
    expect(
      vacationSchema.safeParse({ from: '2026-12-10', to: null, reason: 'freeze' }).success
    ).toBe(true)
  })
})

describe('putting a child on vacation', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T06:00:00Z'))
    resetStore()
    audit.mockClear()
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    store.set('organizations/o1/children/c1', {
      assigned: true,
      name: 'C1',
      branchId: null,
      assignedSpecialistId: 't1',
      fee: { amount: 10000, dueDay: 10, from: '2026-10' },
    })
    app = Fastify({ logger: false })
    const { paymentBoardRoutes } = await import('../board.routes.js')
    const { vacationRoutes } = await import('../vacation.routes.js')
    await app.register(paymentBoardRoutes)
    await app.register(vacationRoutes)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
    vi.useRealTimers()
  })

  const call = (method: 'PUT' | 'DELETE' | 'GET', url: string, payload?: object) =>
    app.inject({ method, url, payload })
  const board = async (month = '') =>
    (await call('GET', `/orgs/o1/payments/board${month ? `?month=${month}` : ''}`)).json()
  const row = (b: { rows: Array<{ childId: string }> }) =>
    b.rows.find((r) => r.childId === 'c1') as unknown as BoardRow
  const invoiceOf = (month: string) => store.get(`organizations/o1/invoices/fee_c1_${month}`)

  it('stops the charges of the months it covers entirely, from now on', async () => {
    await board() // October, November and December are charged
    expect(invoiceOf('2026-12')).toBeDefined()
    store.delete('organizations/o1/invoices/fee_c1_2026-12')

    const res = await call('PUT', '/orgs/o1/children/c1/vacation', {
      from: '2026-12-01',
      to: null,
      note: 'уехали',
    })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ ok: true, zeroed: 0, kept: 0 })
    expect(store.get('organizations/o1/children/c1')).toMatchObject({
      vacation: { from: '2026-12-01', to: null, reason: 'vacation', note: 'уехали' },
    })
    const b = await board()
    expect(invoiceOf('2026-12')).toBeUndefined()
    // nothing is asked for December; what is owed from before stays owed
    expect(row(b)).toMatchObject({
      month: { charged: 0 },
      state: 'overdue',
      vacation: { from: '2026-12-01', to: null },
    })
    // the months before are as they were
    expect(invoiceOf('2026-11')).toBeDefined()
  })

  it('brings an unpaid charge of a covered month to nothing, and leaves one with money on it', async () => {
    await board()
    store.set('organizations/o1/invoices/fee_c1_2026-11', {
      ...store.get('organizations/o1/invoices/fee_c1_2026-11'),
      paidAmount: 4000,
    })

    const res = await call('PUT', '/orgs/o1/children/c1/vacation', {
      from: '2026-11-01',
      to: '2026-12-31',
    })

    expect(res.json()).toMatchObject({ zeroed: 1, kept: 1 })
    expect(invoiceOf('2026-12')).toMatchObject({ amount: 0, status: 'paid' })
    expect(invoiceOf('2026-11')).toMatchObject({ amount: 10000 })
    expect(row(await board())).toMatchObject({ month: { charged: 0, paid: 0 } })
  })

  it('does not stop a month it only partly covers', async () => {
    await board()
    await call('PUT', '/orgs/o1/children/c1/vacation', { from: '2026-12-10', to: '2026-12-20' })
    expect(invoiceOf('2026-12')).toMatchObject({ amount: 10000 })
    expect(row(await board()).vacation).toMatchObject({ from: '2026-12-10', to: '2026-12-20' })
  })

  it('shows on the board only for the months it touches', async () => {
    await call('PUT', '/orgs/o1/children/c1/vacation', { from: '2026-12-10', to: '2026-12-20' })
    expect(row(await board('2026-11')).vacation).toBeNull()
    expect(row(await board('2026-12')).vacation).not.toBeNull()
  })

  it('is taken away with one call, and the child is charged again from the months not yet made', async () => {
    await call('PUT', '/orgs/o1/children/c1/vacation', { from: '2026-12-01', to: null })
    expect((await call('DELETE', '/orgs/o1/children/c1/vacation')).statusCode).toBe(200)
    expect(store.get('organizations/o1/children/c1')?.vacation).toBeNull()
    expect(row(await board()).month.charged).toBe(10000)
  })

  it('is written to the audit trail', async () => {
    await call('PUT', '/orgs/o1/children/c1/vacation', { from: '2026-12-01', to: null })
    await call('DELETE', '/orgs/o1/children/c1/vacation')
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'child.vacation_set', entityId: 'c1', actorId: 'admin1' })
    )
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'child.vacation_cleared' })
    )
  })

  it('lets any specialist of the centre do it, not another branch, and not a parent', async () => {
    member = { uid: 't1', role: 'specialist' }
    expect(
      (await call('PUT', '/orgs/o1/children/c1/vacation', { from: '2026-12-01', to: null }))
        .statusCode
    ).toBe(200)
    member = { uid: 't9', role: 'specialist' }
    expect(
      (await call('PUT', '/orgs/o1/children/c1/vacation', { from: '2026-12-01', to: null }))
        .statusCode
    ).toBe(200)
    member = { uid: 't9', role: 'specialist', branchId: 'b2' }
    expect(
      (await call('PUT', '/orgs/o1/children/c1/vacation', { from: '2026-12-01', to: null }))
        .statusCode
    ).toBe(404)
    member = { uid: 'p1', role: 'parent' }
    expect((await call('DELETE', '/orgs/o1/children/c1/vacation')).statusCode).toBe(403)
  })

  it('keeps the reason, and rejects an illness with no last day', async () => {
    const sick = await call('PUT', '/orgs/o1/children/c1/vacation', {
      from: '2026-12-10',
      to: '2026-12-14',
      reason: 'sick',
    })
    expect(sick.statusCode).toBe(200)
    expect(store.get('organizations/o1/children/c1')).toMatchObject({
      vacation: { from: '2026-12-10', to: '2026-12-14', reason: 'sick' },
    })
    expect(row(await board()).vacation).toMatchObject({ reason: 'sick' })

    const open = await call('PUT', '/orgs/o1/children/c1/vacation', {
      from: '2026-12-10',
      to: null,
      reason: 'sick',
    })
    expect(open.statusCode).toBe(400)
    // the refused request changed nothing
    expect(store.get('organizations/o1/children/c1')).toMatchObject({
      vacation: { to: '2026-12-14', reason: 'sick' },
    })
  })

  it('is checked and needs a real child', async () => {
    expect(
      (await call('PUT', '/orgs/o1/children/c1/vacation', { from: '2026-12-10', to: '2026-12-01' }))
        .statusCode
    ).toBe(400)
    expect(
      (await call('PUT', '/orgs/o1/children/nobody/vacation', { from: '2026-12-01', to: null }))
        .statusCode
    ).toBe(404)
  })
})
