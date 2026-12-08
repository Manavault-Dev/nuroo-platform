/**
 * A parent's history of a centre their child left: who may read it, and what it holds.
 * Real routes and rules over an in-memory Firestore.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import Fastify from 'fastify'
import { resetStore, store } from '../../expenses/__tests__/fakeFirestore.js'
import { attendanceByMonth, formerParentOf, paymentSummary } from '../parentHistory.js'

let user: { uid: string } | null = { uid: 'p1' }

vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})

const ts = (iso: string) => ({ toDate: () => new Date(iso) })
const CHILD = 'organizations/o1/children/c1'

async function get(url: string) {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    ;(request as unknown as { user: typeof user }).user = user
  })
  const { parentHistoryRoute } = await import('../parentHistory.routes.js')
  await app.register(parentHistoryRoute)
  await app.ready()
  const res = await app.inject({ method: 'GET', url })
  await app.close()
  return res
}

describe('who the history belongs to', () => {
  it('is the parent the child had when the centre archived it', () => {
    expect(formerParentOf({ assigned: false, archived: { parentUserId: 'p1' } })).toBe('p1')
    expect(formerParentOf({ assigned: false, removedAt: {}, previousParentUserId: 'p0' })).toBe(
      'p0'
    )
  })

  it('is nobody for a child on the roster, or one whose parent left on their own', () => {
    expect(formerParentOf({ assigned: true, archived: { parentUserId: 'p1' } })).toBeNull()
    expect(
      formerParentOf({ assigned: false, disconnectedAt: {}, previousParentUserId: 'p1' })
    ).toBeNull()
  })
})

describe('what the history adds up', () => {
  it('counts the marked days up to the last one, by month', () => {
    const r = attendanceByMonth(
      [
        { date: '2026-10-01', status: 'present' },
        { date: '2026-10-02', status: 'late' },
        { date: '2026-11-03', status: 'absent' },
        { date: '2026-11-04', status: 'present' },
        { date: '2026-11-20', status: 'present' }, // after the last day
        { date: '2026-11-05', status: 'vacation' },
      ],
      '2026-11-10'
    )
    expect(r.total).toEqual({ present: 2, late: 1, absent: 1 })
    expect(r.months.map((m) => m.month)).toEqual(['2026-11', '2026-10'])
  })

  it('shows what was asked and paid, leaves out what was taken back, and adds up the debt', () => {
    const charge = (
      id: string,
      status: string,
      amount: number,
      paid: number,
      periodStart: string
    ) => ({
      id,
      description: id,
      periodStart,
      dueDate: periodStart,
      amount,
      paid,
      status,
      currency: 'KGS',
    })
    const r = paymentSummary([
      charge('oct', 'paid', 100, 100, '2026-10-01'),
      charge('nov', 'overdue', 100, 30, '2026-11-01'),
      charge('dec', 'canceled', 100, 0, '2026-12-01'),
    ])
    expect(r.charges.map((c) => c.id)).toEqual(['nov', 'oct'])
    expect(r).toMatchObject({ paid: 130, owed: 70, currency: 'KGS' })
  })
})

describe('the routes', () => {
  beforeEach(() => {
    resetStore()
    user = { uid: 'p1' }
    store.set('organizations/o1', { name: 'Солнышко' })
    store.set(CHILD, {
      name: 'Айя',
      assigned: false,
      assignedAt: ts('2026-03-01T08:00:00Z'),
      archived: { reason: 'graduated', leftOn: '2026-11-28', parentUserId: 'p1' },
    })
    store.set('users/p1/pastCentres/o1', { orgId: 'o1', childIds: ['c1'] })
    store.set('children/c1/specialistNotes/n1', {
      orgId: 'o1',
      specialistName: 'Логопед',
      text: 'Хорошо держит звук Р',
      createdAt: ts('2026-11-01T10:00:00Z'),
    })
    store.set('children/c1/specialistNotes/n2', {
      orgId: 'o1',
      text: 'только для сотрудников',
      visibleToParent: false,
      createdAt: ts('2026-11-02T10:00:00Z'),
    })
    store.set('children/c1/specialistNotes/n3', {
      orgId: 'other',
      text: 'другой центр',
      createdAt: ts('2026-11-03T10:00:00Z'),
    })
    store.set('organizations/o1/invoices/fee_c1_2026-11', {
      childId: 'c1',
      orgId: 'o1',
      parentId: 'p1',
      amount: 10000,
      paidAmount: 10000,
      currency: 'KGS',
      description: 'Ноябрь',
      dueDate: '2026-11-10',
      periodStart: '2026-11-01',
      status: 'paid',
      refunds: [],
    })
    store.set('organizations/o1/attendance/2026-11-03_c1', {
      childId: 'c1',
      date: '2026-11-03',
      status: 'present',
    })
  })

  it('lists the centres the child left, with when and why', async () => {
    const res = await get('/parent/history')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      centres: [
        {
          orgId: 'o1',
          orgName: 'Солнышко',
          children: [
            {
              childId: 'c1',
              name: 'Айя',
              reason: 'graduated',
              joinedOn: '2026-03-01',
              leftOn: '2026-11-28',
            },
          ],
        },
      ],
    })
  })

  it("gives the child's notes for the parent, attendance and payments of that time", async () => {
    const res = await get('/parent/history/o1/children/c1')
    expect(res.statusCode).toBe(200)
    const h = res.json()
    expect(h.child).toMatchObject({ orgName: 'Солнышко', name: 'Айя', leftOn: '2026-11-28' })
    expect(h.notes.map((n: { text: string }) => n.text)).toEqual(['Хорошо держит звук Р'])
    expect(h.attendance.total).toEqual({ present: 1, late: 0, absent: 0 })
    expect(h.payments).toMatchObject({ paid: 10000, owed: 0 })
    expect(h.payments.charges[0]).toMatchObject({ description: 'Ноябрь', paid: 10000 })
  })

  it('shows another parent nothing, even with the centre in their list', async () => {
    user = { uid: 'p2' }
    store.set('users/p2/pastCentres/o1', { orgId: 'o1', childIds: ['c1'] })
    expect((await get('/parent/history')).json()).toEqual({ centres: [] })
    expect((await get('/parent/history/o1/children/c1')).statusCode).toBe(404)
  })

  it('shows nothing once the child is back at the centre', async () => {
    store.set(CHILD, { ...store.get(CHILD)!, assigned: true })
    expect((await get('/parent/history')).json()).toEqual({ centres: [] })
    expect((await get('/parent/history/o1/children/c1')).statusCode).toBe(404)
  })

  it('asks who is asking', async () => {
    user = null
    expect((await get('/parent/history')).statusCode).toBe(401)
  })
})
