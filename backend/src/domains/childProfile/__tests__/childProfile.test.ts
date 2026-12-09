/**
 * A child's profile: where they are (admission, group, teacher, programme), their attendance, the
 * diagnostics specialists make, and the journal of successes and events. Real routes and rules
 * over an in-memory Firestore. Today is fixed at 5 December 2026.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from '../../expenses/__tests__/fakeFirestore.js'
import { diagnosticSchema, journalSchema, programSchema } from '../profileModel.js'

type Member = { uid: string; role: string; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgAdmin: async (
    _req: unknown,
    reply: { code: (n: number) => { send: (b: unknown) => void } }
  ) => {
    if (member.role !== 'org_admin') {
      reply.code(403).send({ error: 'Only organization admins can perform this action' })
      return null
    }
    return member
  },
  requireOrgMember: async () => member,
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))
vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})
const audit = vi.fn()
vi.mock('../../../infrastructure/audit/audit.js', () => ({
  writeAudit: (o: unknown) => audit(o),
}))

const O = 'organizations/o1'
const childPath = (id: string) => `${O}/children/${id}`

describe('what is checked on the way in', () => {
  const base = { date: '2026-12-01', area: 'Логопед' }

  it('wants a diagnostic to say whose it is, and to hold a score or a conclusion', () => {
    expect(diagnosticSchema.safeParse({ ...base, scores: { speech: 3 } }).success).toBe(true)
    expect(diagnosticSchema.safeParse({ ...base, conclusion: 'Динамика есть' }).success).toBe(true)
    expect(diagnosticSchema.safeParse({ ...base }).success).toBe(false)
    expect(diagnosticSchema.safeParse({ ...base, area: ' ', scores: { speech: 3 } }).success).toBe(
      false
    )
  })

  it('keeps scores between 1 and 5, whole, and only in the known areas', () => {
    const score = (scores: object) => diagnosticSchema.safeParse({ ...base, scores }).success
    expect(score({ speech: 0 })).toBe(false)
    expect(score({ speech: 6 })).toBe(false)
    expect(score({ speech: 2.5 })).toBe(false)
    expect(score({ dancing: 3 })).toBe(false)
    expect(score({ speech: 1, selfCare: 5 })).toBe(true)
  })

  it('wants a title for a journal entry and a known type', () => {
    const entry = (o: object) =>
      journalSchema.safeParse({
        type: 'achievement',
        date: '2026-12-01',
        title: 'Сказал «мама»',
        ...o,
      }).success
    expect(entry({})).toBe(true)
    expect(entry({ title: ' ' })).toBe(false)
    expect(entry({ type: 'gossip' })).toBe(false)
    expect(entry({ type: 'event', kind: 'illness' })).toBe(true)
    expect(entry({ type: 'event', kind: 'flood' })).toBe(false)
  })

  it('drops a class named twice from a programme', () => {
    expect(programSchema.parse({ classes: ['Логопед', 'Логопед', 'Английский'] }).classes).toEqual([
      'Логопед',
      'Английский',
    ])
  })
})

describe('the routes', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T06:00:00Z'))
    resetStore()
    audit.mockClear()
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    store.set(childPath('c1'), { assigned: true, name: 'Айя', branchId: null })
    store.set(childPath('c2'), { assigned: true, name: 'Бек', branchId: null })
    store.set(`${O}/members/t1`, { role: 'specialist' })
    store.set('specialists/t1', { fullName: 'Мээрим Т.' })
    store.set('specialists/t1/groups/g1', {
      orgId: 'o1',
      name: 'Средняя группа',
      color: '#22c55e',
      childIds: ['c1'],
    })
    app = Fastify({ logger: false })
    const { childProfileDomain } = await import('../index.js')
    await app.register(childProfileDomain)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
    vi.useRealTimers()
  })

  const call = (method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, payload })
  const base = '/orgs/o1/children/c1'

  describe('placement', () => {
    it('names the group, its teacher, the admission day and the programme', async () => {
      store.set(childPath('c1'), {
        assigned: true,
        name: 'Айя',
        enrolledAt: '2026-09-01',
        program: ['Логопед'],
      })
      const res = (await call('GET', `${base}/placement`)).json()
      expect(res).toMatchObject({
        ok: true,
        enrolledAt: '2026-09-01',
        program: ['Логопед'],
        teacher: { id: 't1', name: 'Мээрим Т.' },
        groups: [{ id: 'g1', name: 'Средняя группа' }],
      })
      expect(res.catalog).toContain('Английский')
    })

    it('says so when the child is in no group and has nobody assigned', async () => {
      const res = (await call('GET', '/orgs/o1/children/c2/placement')).json()
      expect(res).toMatchObject({ groups: [], teacher: null, enrolledAt: null, program: [] })
    })

    it('falls back to the teacher the child is assigned to', async () => {
      store.set(childPath('c2'), { assigned: true, name: 'Бек', assignedSpecialistId: 't1' })
      const res = (await call('GET', '/orgs/o1/children/c2/placement')).json()
      expect(res.teacher).toEqual({ id: 't1', name: 'Мээрим Т.' })
    })

    it('shows any child of the centre to any specialist, but not across branches', async () => {
      member = { uid: 't9', role: 'specialist' }
      expect((await call('GET', `${base}/placement`)).statusCode).toBe(200)
      member = { uid: 't9', role: 'specialist', branchId: 'b2' }
      expect((await call('GET', `${base}/placement`)).statusCode).toBe(404)
    })

    it('lets an admin set and clear the admission day, and writes it down', async () => {
      const set = await call('PUT', `${base}/enrollment`, { enrolledAt: '2026-09-01' })
      expect(set.statusCode).toBe(200)
      expect(store.get(childPath('c1'))).toMatchObject({ enrolledAt: '2026-09-01' })
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'child.enrollment_set', actorId: 'admin1' })
      )
      await call('PUT', `${base}/enrollment`, { enrolledAt: null })
      expect(store.get(childPath('c1'))?.enrolledAt).toBeNull()
      expect((await call('PUT', `${base}/enrollment`, { enrolledAt: '1.9.2026' })).statusCode).toBe(
        400
      )
    })

    it('keeps the admission day and the programme to admins', async () => {
      member = { uid: 't1', role: 'specialist' }
      expect(
        (await call('PUT', `${base}/enrollment`, { enrolledAt: '2026-09-01' })).statusCode
      ).toBe(403)
      expect((await call('PUT', `${base}/program`, { classes: ['Логопед'] })).statusCode).toBe(403)
    })

    it('saves the programme, and offers a class typed in for one child to the next', async () => {
      const res = await call('PUT', `${base}/program`, { classes: ['Логопед', 'Шахматы'] })
      expect(res.json()).toMatchObject({ ok: true, program: ['Логопед', 'Шахматы'] })
      expect(store.get(childPath('c1'))?.program).toEqual(['Логопед', 'Шахматы'])
      const other = (await call('GET', '/orgs/o1/children/c2/placement')).json()
      expect(other.catalog).toContain('Шахматы')
      expect(other.catalog).toContain('Английский')
    })

    it("lets an admin set the organization's list of classes", async () => {
      await call('PUT', '/orgs/o1/program-classes', { classes: ['Рисование'] })
      const res = (await call('GET', `${base}/placement`)).json()
      expect(res.catalog).toEqual(['Рисование'])
    })
  })

  describe('attendance of one child', () => {
    it('lists the marked days, newest first, and leaves other children out', async () => {
      store.set(`${O}/attendance/2026-12-01_c1`, {
        childId: 'c1',
        date: '2026-12-01',
        status: 'present',
      })
      store.set(`${O}/attendance/2026-12-03_c1`, {
        childId: 'c1',
        date: '2026-12-03',
        status: 'absent',
      })
      store.set(`${O}/attendance/2026-12-03_c2`, {
        childId: 'c2',
        date: '2026-12-03',
        status: 'late',
      })
      const res = (await call('GET', `${base}/attendance`)).json()
      expect(res.days).toEqual([
        { date: '2026-12-03', status: 'absent' },
        { date: '2026-12-01', status: 'present' },
      ])
    })
  })

  describe('diagnostics', () => {
    const diag = (o: object = {}) => ({
      date: '2026-12-01',
      area: 'Логопед',
      scores: { speech: 3, attention: 4 },
      conclusion: 'Звуки [р], [л] нестабильны',
      recommendations: 'Артикуляционная гимнастика',
      ...o,
    })

    it('records one, with the author, and lists the newest first', async () => {
      member = { uid: 't1', role: 'specialist' }
      expect(
        (await call('POST', `${base}/diagnostics`, diag({ date: '2026-09-01' }))).statusCode
      ).toBe(201)
      await call('POST', `${base}/diagnostics`, diag({ date: '2026-12-01', scores: { speech: 4 } }))

      const list = (await call('GET', `${base}/diagnostics`)).json().items
      expect(list.map((d: { date: string }) => d.date)).toEqual(['2026-12-01', '2026-09-01'])
      expect(list[0]).toMatchObject({
        area: 'Логопед',
        scores: { speech: 4 },
        authorId: 't1',
        authorName: 'Мээрим Т.',
        visibleToParent: false,
      })
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'child.diagnostic_saved', actorId: 't1' })
      )
    })

    it('refuses a day to come and an empty diagnostic', async () => {
      expect(
        (await call('POST', `${base}/diagnostics`, diag({ date: '2026-12-06' }))).statusCode
      ).toBe(400)
      expect(
        (await call('POST', `${base}/diagnostics`, { date: '2026-12-01', area: 'Логопед' }))
          .statusCode
      ).toBe(400)
    })

    it('lets the author change it, and a score taken away is gone', async () => {
      member = { uid: 't1', role: 'specialist' }
      const id = (await call('POST', `${base}/diagnostics`, diag())).json().id
      const res = await call('PUT', `${base}/diagnostics/${id}`, diag({ scores: { speech: 5 } }))
      expect(res.statusCode).toBe(200)
      const [item] = (await call('GET', `${base}/diagnostics`)).json().items
      expect(item.scores).toEqual({ speech: 5 })
      expect(item.authorId).toBe('t1')
    })

    it("keeps another specialist's diagnostic from being changed or removed, but not from an admin", async () => {
      store.set(`${O}/members/t2`, { role: 'specialist' })
      member = { uid: 't1', role: 'specialist' }
      const id = (await call('POST', `${base}/diagnostics`, diag())).json().id

      store.set('specialists/t2/groups/g2', { orgId: 'o1', name: 'Другая', childIds: ['c1'] })
      member = { uid: 't2', role: 'specialist' }
      expect((await call('PUT', `${base}/diagnostics/${id}`, diag())).statusCode).toBe(403)
      expect((await call('DELETE', `${base}/diagnostics/${id}`)).statusCode).toBe(403)

      member = { uid: 'admin1', role: 'org_admin', branchId: null }
      expect((await call('DELETE', `${base}/diagnostics/${id}`)).statusCode).toBe(200)
      expect((await call('GET', `${base}/diagnostics`)).json().items).toEqual([])
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'child.diagnostic_deleted', actorId: 'admin1' })
      )
    })

    it('answers 404 for a diagnostic that is not there', async () => {
      expect((await call('DELETE', `${base}/diagnostics/nothing`)).statusCode).toBe(404)
    })
  })

  describe('journal', () => {
    it('adds a success and an event, filtered by nothing but ordered newest first', async () => {
      await call('POST', `${base}/journal`, {
        type: 'achievement',
        date: '2026-11-20',
        title: 'Впервые сказал «мама»',
        visibleToParent: true,
      })
      await call('POST', `${base}/journal`, {
        type: 'event',
        kind: 'illness',
        date: '2026-12-02',
        title: 'Болел ОРВИ',
        text: 'Вернулся 5 декабря',
      })
      const items = (await call('GET', `${base}/journal`)).json().items
      expect(items.map((i: { title: string }) => i.title)).toEqual([
        'Болел ОРВИ',
        'Впервые сказал «мама»',
      ])
      expect(items[0]).toMatchObject({ type: 'event', kind: 'illness', authorId: 'admin1' })
      expect(items[1]).toMatchObject({ type: 'achievement', kind: null, visibleToParent: true })
    })

    it('gives an event without a kind the kind "other", and ignores a kind on a success', async () => {
      await call('POST', `${base}/journal`, {
        type: 'event',
        date: '2026-12-02',
        title: 'Праздник',
      })
      await call('POST', `${base}/journal`, {
        type: 'achievement',
        kind: 'illness',
        date: '2026-12-02',
        title: 'Нарисовал дом',
      })
      const items = (await call('GET', `${base}/journal`)).json().items
      const byTitle = Object.fromEntries(items.map((i: { title: string }) => [i.title, i]))
      expect(byTitle['Праздник'].kind).toBe('other')
      expect(byTitle['Нарисовал дом'].kind).toBeNull()
    })

    it('lets the author edit and remove an entry, and nobody else but an admin', async () => {
      member = { uid: 't1', role: 'specialist' }
      const id = (
        await call('POST', `${base}/journal`, {
          type: 'achievement',
          date: '2026-12-01',
          title: 'Успех',
        })
      ).json().id
      expect(
        (
          await call('PUT', `${base}/journal/${id}`, {
            type: 'achievement',
            date: '2026-12-01',
            title: 'Новое',
          })
        ).statusCode
      ).toBe(200)
      expect((await call('GET', `${base}/journal`)).json().items[0].title).toBe('Новое')

      store.set('specialists/t2/groups/g2', { orgId: 'o1', name: 'Другая', childIds: ['c1'] })
      member = { uid: 't2', role: 'specialist' }
      expect((await call('DELETE', `${base}/journal/${id}`)).statusCode).toBe(403)
      member = { uid: 't1', role: 'specialist' }
      expect((await call('DELETE', `${base}/journal/${id}`)).statusCode).toBe(200)
    })

    it('refuses a day to come', async () => {
      expect(
        (
          await call('POST', `${base}/journal`, {
            type: 'achievement',
            date: '2026-12-06',
            title: 'Завтра',
          })
        ).statusCode
      ).toBe(400)
    })

    it('is open to every specialist of the centre, and closed to another branch', async () => {
      member = { uid: 't9', role: 'specialist' }
      expect((await call('GET', `${base}/journal`)).statusCode).toBe(200)
      member = { uid: 't9', role: 'specialist', branchId: 'b2' }
      expect((await call('GET', `${base}/journal`)).statusCode).toBe(404)
      expect(
        (
          await call('POST', `${base}/journal`, {
            type: 'achievement',
            date: '2026-12-01',
            title: 'X',
          })
        ).statusCode
      ).toBe(404)
    })
  })
})
