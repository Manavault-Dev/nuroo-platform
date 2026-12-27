/**
 * Attendance by group, end to end: real routes and rules over an in-memory Firestore. Today is
 * fixed at 5 December 2026.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from '../../expenses/__tests__/fakeFirestore.js'

type Member = { uid: string; role: string; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }
let featureOn = true

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: async () => member,
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))
vi.mock('../../payments/planLimits.js', () => ({
  checkOrgHasFeature: async () =>
    featureOn ? { ok: true } : { ok: false, error: 'Upgrade your plan' },
}))
vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
const dispatch = vi.fn()
vi.mock('../../../modules/notifications/notification.service.js', () => ({
  dispatch: (payload: unknown) => dispatch(payload),
}))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { attendanceBoardRoutes } = await import('../attendanceBoard.routes.js')
  await app.register(attendanceBoardRoutes)
  await app.ready()
  return app
}

const child = (id: string, over: Record<string, unknown> = {}) =>
  store.set(`organizations/o1/children/${id}`, {
    assigned: true,
    name: id.toUpperCase(),
    branchId: null,
    ...over,
  })
const group = (owner: string, id: string, name: string, childIds: string[]) =>
  store.set(`specialists/${owner}/groups/${id}`, { orgId: 'o1', name, childIds })

describe('attendance by group', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T06:00:00Z'))
    resetStore()
    featureOn = true
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    store.set('organizations/o1/members/t1', { role: 'specialist' })
    store.set('organizations/o1/members/t2', { role: 'specialist' })
    store.set('specialists/t1', { fullName: 'Айгуль' })
    child('a')
    child('b')
    child('c')
    child('d', { assignedSpecialistId: 't2' })
    group('t1', 'g1', 'Ромашки', ['a', 'b'])
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
    vi.useRealTimers()
  })

  const board = async (q = '') =>
    (await app.inject({ method: 'GET', url: `/orgs/o1/attendance/board${q}` })).json()
  const save = (payload: object) =>
    app.inject({ method: 'PUT', url: '/orgs/o1/attendance/day', payload })

  describe('the board', () => {
    it('gives an admin every group and the children who are in none', async () => {
      const b = await board()
      expect(b.date).toBe('2026-12-05')
      expect(b.groups.map((g: { key: string }) => g.key)).toEqual(['g:t1:g1', 'none'])
      expect(b.groups[0]).toMatchObject({ name: 'Ромашки', ownerName: 'Айгуль' })
      expect(b.groups[0].children.map((c: { childId: string }) => c.childId)).toEqual(['a', 'b'])
      expect(b.groups[1].children.map((c: { childId: string }) => c.childId)).toEqual(['c', 'd'])
    })

    it('has nobody marked until someone saves', async () => {
      const b = await board()
      expect(b.groups[0].children.every((c: { status: unknown }) => c.status === null)).toBe(true)
      expect(b.groups[0].markedAt).toBeNull()
    })

    it('gives a specialist every group and every child, like an admin', async () => {
      group('t2', 'g2', 'Другая', ['c'])
      member = { uid: 't1', role: 'specialist' }
      const b = await board()
      expect(b.groups.map((g: { key: string }) => g.key)).toEqual(['g:t1:g1', 'g:t2:g2', 'none'])
      expect(b.groups[2].children.map((c: { childId: string }) => c.childId)).toEqual(['d'])
    })

    it('shows a specialist of one branch only that branch', async () => {
      child('f', { branchId: 'b2' })
      group('t1', 'g4', 'Север', ['f'])
      member = { uid: 't2', role: 'specialist', branchId: 'b2' }
      const b = await board()
      expect(b.groups.map((g: { key: string }) => g.key)).toEqual(['g:t1:g4'])
    })

    it("finds a group's children through its parents too", async () => {
      store.set('specialists/t1/groups/g3', { orgId: 'o1', name: 'Через родителей' })
      store.set('specialists/t1/groups/g3/parents/p1', { childIds: ['c'] })
      const b = await board()
      const g3 = b.groups.find((g: { key: string }) => g.key === 'g:t1:g3')
      expect(g3.children.map((c: { childId: string }) => c.childId)).toEqual(['c'])
    })

    it('hides children who left, and shows an admin of one branch only that branch', async () => {
      child('e', { removedAt: new Date() })
      child('f', { branchId: 'b2' })
      group('t1', 'g4', 'Север', ['f'])
      member = { uid: 'a2', role: 'org_admin', branchId: 'b2' }
      const b = await board()
      expect(b.groups.map((g: { key: string }) => g.key)).toEqual(['g:t1:g4'])
      expect(JSON.stringify(b)).not.toContain('"childId":"e"')
    })

    it('is for admins and specialists only, and for plans that have it', async () => {
      member = { uid: 'p', role: 'parent' }
      expect(
        (await app.inject({ method: 'GET', url: '/orgs/o1/attendance/board' })).statusCode
      ).toBe(403)
      member = { uid: 'admin1', role: 'org_admin' }
      featureOn = false
      expect(
        (await app.inject({ method: 'GET', url: '/orgs/o1/attendance/board' })).statusCode
      ).toBe(403)
      featureOn = true
      expect(
        (await app.inject({ method: 'GET', url: '/orgs/o1/attendance/board?date=nope' })).statusCode
      ).toBe(400)
    })
  })

  describe('saving a day', () => {
    it('saves the whole group at once, and the board then shows it', async () => {
      const res = await save({
        date: '2026-12-05',
        entries: [
          { childId: 'a', status: 'present' },
          { childId: 'b', status: 'absent' },
        ],
      })
      expect(res.json()).toEqual({ ok: true, saved: 2 })
      expect(store.get('organizations/o1/attendance/2026-12-05_b')).toMatchObject({
        childId: 'b',
        childName: 'B',
        date: '2026-12-05',
        status: 'absent',
        markedBy: 'admin1',
      })
      const g = (await board()).groups[0]
      expect(g.children.map((c: { status: string }) => c.status)).toEqual(['present', 'absent'])
      expect(g.markedAt).not.toBeNull()
    })

    it('can be saved again: the last status of a child wins, and present clears a note', async () => {
      store.set('organizations/o1/attendance/2026-12-05_a', {
        childId: 'a',
        date: '2026-12-05',
        status: 'absent',
        note: 'болеет',
      })
      await save({
        date: '2026-12-05',
        entries: [
          { childId: 'a', status: 'late' },
          { childId: 'a', status: 'present' },
        ],
      })
      expect(store.get('organizations/o1/attendance/2026-12-05_a')).toMatchObject({
        status: 'present',
        note: null,
      })
    })

    it('takes a mark back with "none": the child is not marked again, not present either', async () => {
      store.set('organizations/o1/attendance/2026-12-05_a', {
        childId: 'a',
        date: '2026-12-05',
        status: 'present',
      })
      const res = await save({
        date: '2026-12-05',
        entries: [
          { childId: 'a', status: 'none' },
          { childId: 'b', status: 'absent' },
        ],
      })
      expect(res.json()).toEqual({ ok: true, saved: 1 })
      expect(store.get('organizations/o1/attendance/2026-12-05_a')).toBeUndefined()
      const g = (await board()).groups[0]
      expect(g.children.map((c: { status: string | null }) => c.status)).toEqual([null, 'absent'])
    })

    it('writes nothing for a child who was never marked and is still not', async () => {
      const res = await save({
        date: '2026-12-05',
        entries: [{ childId: 'c', status: 'none' }],
      })
      expect(res.json()).toEqual({ ok: true, saved: 0 })
      expect(store.get('organizations/o1/attendance/2026-12-05_c')).toBeUndefined()
    })

    it('can fix an earlier day but not a day that has not come', async () => {
      const entries = [{ childId: 'a', status: 'absent' }]
      expect((await save({ date: '2026-12-01', entries })).statusCode).toBe(200)
      expect((await save({ date: '2026-12-06', entries })).statusCode).toBe(400)
    })

    it('lets a specialist mark any child of the centre', async () => {
      member = { uid: 't1', role: 'specialist' }
      const res = await save({
        date: '2026-12-05',
        entries: [
          { childId: 'a', status: 'present' },
          { childId: 'd', status: 'absent' },
        ],
      })
      expect(res.statusCode).toBe(200)
    })

    it("saves nothing when one child is not the person's to mark (another branch)", async () => {
      child('a', { branchId: 'b1' })
      child('d', { branchId: 'b2' })
      member = { uid: 't1', role: 'specialist', branchId: 'b1' }
      const res = await save({
        date: '2026-12-05',
        entries: [
          { childId: 'a', status: 'absent' },
          { childId: 'd', status: 'absent' },
        ],
      })
      expect(res.statusCode).toBe(403)
      expect(res.json().childIds).toEqual(['d'])
      expect(store.get('organizations/o1/attendance/2026-12-05_a')).toBeUndefined()
    })

    it('is checked: real statuses, a real day, at least one child', async () => {
      const ok = { childId: 'a', status: 'present' }
      expect((await save({ date: '2026-12-05', entries: [] })).statusCode).toBe(400)
      expect((await save({ date: '5.12.2026', entries: [ok] })).statusCode).toBe(400)
      expect(
        (await save({ date: '2026-12-05', entries: [{ childId: 'a', status: 'vacation' }] }))
          .statusCode
      ).toBe(400)
    })
  })

  describe('telling the parent about an absence', () => {
    const settle = () => new Promise((resolve) => setImmediate(resolve))
    const mark = async (status: string, date = '2026-12-05', childId = 'a') => {
      await save({ date, entries: [{ childId, status }] })
      await settle()
    }
    beforeEach(() => {
      dispatch.mockReset()
      child('a', { parentUserId: 'mum' })
    })

    it('tells the parent when the child is marked absent today', async () => {
      await mark('absent')

      expect(dispatch).toHaveBeenCalledTimes(1)
      expect(dispatch.mock.calls[0][0]).toMatchObject({
        userId: 'mum',
        type: 'child_absent',
        body: 'A: сегодня отмечено отсутствие',
        dedupKey: 'child_absent:2026-12-05:a',
      })
    })

    it('says it once, however often the group is saved', async () => {
      await mark('absent')
      await mark('absent')

      expect(dispatch).toHaveBeenCalledTimes(1)
    })

    it('says nothing about a child who is here, late, or about an earlier day', async () => {
      await mark('present')
      await mark('late')
      await mark('absent', '2026-12-04')

      expect(dispatch).not.toHaveBeenCalled()
    })

    it('has nobody to tell when no parent is connected', async () => {
      await mark('absent', '2026-12-05', 'b')

      expect(dispatch).not.toHaveBeenCalled()
    })
  })

  describe('vacation', () => {
    it('shows as vacation on the days it covers, without anyone marking it', async () => {
      store.set('organizations/o1/children/a', {
        ...store.get('organizations/o1/children/a'),
        vacation: { from: '2026-12-01', to: '2026-12-10', reason: 'vacation' },
      })
      const g = (await board()).groups[0]
      expect(g.children[0]).toMatchObject({
        childId: 'a',
        status: 'vacation',
        vacation: { from: '2026-12-01', to: '2026-12-10', reason: 'vacation' },
      })
      expect(g.children[1].status).toBeNull()
      // a day outside it is an ordinary day
      expect((await board('?date=2026-12-11')).groups[0].children[0].status).toBeNull()
    })

    it('gives way to a saved status: the child came anyway', async () => {
      store.set('organizations/o1/children/a', {
        ...store.get('organizations/o1/children/a'),
        vacation: { from: '2026-12-01', to: null, reason: 'vacation' },
      })
      await save({ date: '2026-12-05', entries: [{ childId: 'a', status: 'present' }] })
      expect((await board()).groups[0].children[0].status).toBe('present')
    })
  })
})
