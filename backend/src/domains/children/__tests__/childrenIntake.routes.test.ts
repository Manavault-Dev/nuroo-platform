/**
 * The child's questionnaire: a parent fills it in, and a specialist can fill it in or correct
 * it from what the parent told them. Every staff change is kept, and a specialist reaches only
 * their own children.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { createMemoryDb } from '../../payments/__tests__/memoryDb.js'

const { db, store, ts } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../content/orgContentParent.service.js', () => ({
  requireParentOrgAccess: async (_db: unknown, uid: string) => (uid === 'p1' ? { ok: true } : null),
}))

let caller = 'spec1'
const INTAKE = 'organizations/o1/children/c1/intake/main'
const history = () =>
  [...store.entries()]
    .filter(([p]) => p.startsWith(`${INTAKE}/history/`))
    .map(([, d]) => d as Record<string, any>)

describe('the child questionnaire (routes)', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    store.clear()
    caller = 'spec1'
    store.set('organizations/o1/members/admin1', { role: 'org_admin', status: 'active' })
    store.set('organizations/o1/members/spec1', { role: 'specialist', status: 'active' })
    store.set('organizations/o1/members/spec2', { role: 'specialist', status: 'active' })
    store.set('organizations/o1/members/spec3', { role: 'specialist', status: 'active' })
    store.set('organizations/o1/children/c1', {
      assigned: true,
      assignedSpecialistId: 'spec1',
      parentUserId: 'p1',
    })
    // spec3 reaches c1 through one of their groups
    store.set('specialists/spec3/groups/g1', { orgId: 'o1' })
    store.set('specialists/spec3/groups/g1/parents/p1', { childIds: ['c1'] })
    store.set('users/spec1', { name: 'Айгуль Специалист' })
    store.set('users/admin1', { name: 'Админ Центра' })
    app = Fastify({ logger: false })
    app.addHook('onRequest', async (request) => {
      ;(request as unknown as { user: unknown }).user = { uid: caller }
    })
    const { childrenIntakeRoute } = await import('../childrenIntake.routes.js')
    await app.register(childrenIntakeRoute)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  const put = (payload: Record<string, unknown>, childId = 'c1') =>
    app.inject({ method: 'PUT', url: `/orgs/o1/children/${childId}/intake`, payload })
  const get = () => app.inject({ method: 'GET', url: '/orgs/o1/children/c1/intake' })
  const getHistory = () => app.inject({ method: 'GET', url: '/orgs/o1/children/c1/intake/history' })

  describe('a specialist fills it in from what the parent said', () => {
    it('saves the answers, says who wrote them, and keeps the change', async () => {
      const res = await put({
        mainConcerns: 'Не говорит',
        walkedAt: '12 мес',
        infoSource: 'parent_words',
        sourceNote: 'Со слов мамы, при встрече',
      })

      expect(res.statusCode).toBe(200)
      expect(store.get(INTAKE)).toMatchObject({
        mainConcerns: 'Не говорит',
        walkedAt: '12 мес',
        lastEditedBy: 'spec1',
        lastEditedByRole: 'specialist',
        infoSource: 'parent_words',
        sourceNote: 'Со слов мамы, при встрече',
      })
      const [entry] = history()
      expect(entry).toMatchObject({
        byUid: 'spec1',
        byRole: 'specialist',
        infoSource: 'parent_words',
        completed: false,
      })
      expect(entry.changes).toEqual({
        mainConcerns: { from: null, to: 'Не говорит' },
        walkedAt: { from: null, to: '12 мес' },
      })
    })

    it('the parent then sees it in their own questionnaire', async () => {
      await put({ mainConcerns: 'Не говорит' })
      caller = 'p1'
      const res = await get()

      expect(res.json().intake).toMatchObject({
        mainConcerns: 'Не говорит',
        lastEditedByRole: 'specialist',
      })
    })

    it('keeps each later correction, with what the answer was before', async () => {
      await put({ mainConcerns: 'Не говорит' })
      await put({ mainConcerns: 'Не говорит, плохо спит' })

      const changes = history().map((h) => h.changes.mainConcerns)
      expect(changes).toContainEqual({ from: 'Не говорит', to: 'Не говорит, плохо спит' })
      expect(history()).toHaveLength(2)
    })

    it('does not log a save that changes nothing', async () => {
      await put({ mainConcerns: 'Не говорит' })
      await put({ mainConcerns: 'Не говорит' })
      expect(history()).toHaveLength(1)
    })

    it('marks it filled when the specialist completes it, without taking a parent’s place', async () => {
      store.set(INTAKE, {
        filledAt: ts('2026-11-01T00:00:00Z'),
        filledByParentUid: 'p1',
        walkedAt: '12 мес',
      })

      await put({ mainConcerns: 'Не говорит', submitted: true })

      const doc = store.get(INTAKE) as Record<string, any>
      expect(doc.completedByStaffUid).toBe('spec1')
      expect(doc.filledByParentUid).toBe('p1') // still the parent's
      expect(doc.filledAt.toDate().toISOString()).toBe('2026-11-01T00:00:00.000Z') // not moved
      expect(history()[0].completed).toBe(true)
    })

    it('a questionnaire nobody had filled becomes filled when the specialist completes it', async () => {
      await put({ mainConcerns: 'Не говорит', submitted: true })
      const doc = store.get(INTAKE) as Record<string, any>
      expect(doc.filledAt).toBeTruthy()
      expect(doc.completedByStaffUid).toBe('spec1')
      expect(doc.filledByParentUid).toBeUndefined()
    })

    it('refuses an unknown source of information', async () => {
      const res = await put({ mainConcerns: 'x', infoSource: 'a dream' })
      expect(res.statusCode).toBe(400)
      expect(store.get(INTAKE)).toBeUndefined()
    })
  })

  describe('who may change a child’s answers', () => {
    it('any specialist of the centre may, not only the one the child is assigned to', async () => {
      caller = 'spec2'
      expect((await put({ mainConcerns: 'коллега' })).statusCode).toBe(200)
    })

    it('a specialist of another branch may not, and nothing is written', async () => {
      store.set('organizations/o1/members/spec4', {
        role: 'specialist',
        status: 'active',
        branchId: 'b2',
      })
      caller = 'spec4'
      const res = await put({ mainConcerns: 'чужой филиал' })

      expect(res.statusCode).toBe(403)
      expect(store.get(INTAKE)).toBeUndefined()
      expect(history()).toHaveLength(0)
    })

    it('a specialist who has the child through a group may', async () => {
      caller = 'spec3'
      expect((await put({ mainConcerns: 'из группы' })).statusCode).toBe(200)
    })

    it('an administrator may change any child of the organization', async () => {
      caller = 'admin1'
      const res = await put({ mainConcerns: 'от администратора' })

      expect(res.statusCode).toBe(200)
      expect(store.get(INTAKE)).toMatchObject({ lastEditedByRole: 'org_admin' })
      expect(history()[0]).toMatchObject({ byRole: 'org_admin' })
    })

    it('someone outside the organization may not', async () => {
      caller = 'stranger'
      expect((await put({ mainConcerns: 'x' })).statusCode).toBe(403)
    })
  })

  describe('a parent filling it in themselves', () => {
    beforeEach(() => {
      caller = 'p1'
    })

    it('saves as before, marks the form filled when submitted, and is not logged as staff', async () => {
      await put({ mainConcerns: 'Не говорит' })
      const res = await put({ walkedAt: '12 мес', submitted: true })

      expect(res.statusCode).toBe(200)
      expect(store.get(INTAKE)).toMatchObject({
        mainConcerns: 'Не говорит',
        walkedAt: '12 мес',
        lastEditedByRole: 'parent',
        filledByParentUid: 'p1',
      })
      expect(history()).toHaveLength(0)
    })
  })

  describe('the history of changes', () => {
    it('shows staff who changed what, newest first, with their names', async () => {
      await put({ mainConcerns: 'Первая запись' })
      caller = 'admin1'
      await put({ walkedAt: '13 мес' })

      const res = await getHistory()

      expect(res.statusCode).toBe(200)
      const { entries } = res.json()
      expect(entries).toHaveLength(2)
      expect(entries.map((e: { byName: string }) => e.byName).sort()).toEqual([
        'Админ Центра',
        'Айгуль Специалист',
      ])
      expect(entries[0].at >= entries[1].at).toBe(true)
    })

    it('is not for parents', async () => {
      await put({ mainConcerns: 'x' })
      caller = 'p1'
      expect((await getHistory()).statusCode).toBe(403)
    })
  })
})
