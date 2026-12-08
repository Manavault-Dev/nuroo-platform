/**
 * "Remind the debtors": who is reminded, who cannot be, and that a second tap does not nag.
 * Real route and rules over an in-memory Firestore; the notification sender is replaced so
 * nothing is sent. Today is fixed at 5 December 2026.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from '../../../expenses/__tests__/fakeFirestore.js'
import { debtReminderMessage, planDebtReminders, REMIND_EVERY_DAYS } from '../debtReminders.js'
import type { BoardRow } from '../paymentBoard.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }

vi.mock('../../../../infrastructure/auth/rbac.js', () => ({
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
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))

vi.mock('../../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})

const dispatch = vi.fn(async (_payload: unknown) => undefined)
vi.mock('../../../../modules/notifications/notification.service.js', () => ({
  dispatch: (p: unknown) => dispatch(p),
}))

const audit = vi.fn()
vi.mock('../../../../infrastructure/audit/audit.js', () => ({
  writeAudit: (o: unknown) => audit(o),
}))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { paymentBoardRoutes } = await import('../board.routes.js')
  await app.register(paymentBoardRoutes)
  await app.ready()
  return app
}

const row = (over: Partial<BoardRow> = {}): BoardRow => ({
  childId: 'c1',
  name: 'Айя',
  parentId: 'p1',
  branchId: null,
  plan: { amount: 10000, dueDay: 10 },
  month: { charged: 10000, paid: 0, remaining: 10000, invoiceId: 'x' },
  debt: { total: 10000, overdue: 10000 },
  state: 'overdue',
  owing: [],
  vacation: null,
  archived: null,
  ...over,
})

describe('who is reminded', () => {
  it('is a child whose debt is late and whose parent has the app', () => {
    const plan = planDebtReminders([row()], new Map(), '2026-12-05')
    expect(plan.send.map((r) => r.childId)).toEqual(['c1'])
  })

  it('leaves out a debt whose day has not come, and a child who owes nothing', () => {
    const plan = planDebtReminders(
      [
        row({ childId: 'a', debt: { total: 10000, overdue: 0 }, state: 'pending' }),
        row({ childId: 'b', debt: { total: 0, overdue: 0 }, state: 'paid' }),
      ],
      new Map(),
      '2026-12-05'
    )
    expect(plan).toEqual({ send: [], noParent: [], recently: [] })
  })

  it('names a late child without a parent in the app, so the administrator can call them', () => {
    const plan = planDebtReminders([row({ parentId: null })], new Map(), '2026-12-05')
    expect(plan.send).toEqual([])
    expect(plan.noParent.map((r) => r.childId)).toEqual(['c1'])
  })

  it(`does not remind a family again within ${REMIND_EVERY_DAYS} days, but does after`, () => {
    const on = (day: string) => planDebtReminders([row()], new Map([['c1', day]]), '2026-12-05')
    expect(on('2026-12-05').recently).toHaveLength(1)
    expect(on('2026-12-03').recently).toHaveLength(1)
    expect(on('2026-12-02').send).toHaveLength(1)
    expect(on('2026-11-01').send).toHaveLength(1)
  })
})

describe('what the parent reads', () => {
  it('names the child and how much is late, and says who to tell if it was already paid', () => {
    const message = debtReminderMessage(
      row({ name: 'Билалов Байзак', debt: { total: 96000, overdue: 64000.5 } })
    )
    expect(message.title).toBe('Напоминание об оплате')
    expect(message.body).toContain('Билалов Байзак')
    expect(message.body).toContain('64')
    expect(message.body).toContain('KGS')
    expect(message.body).toContain('сообщите администратору')
  })

  it('carries no payment link, since a payment may be handed over in person', () => {
    expect(debtReminderMessage(row()).body).not.toMatch(/ссылк|нажмите/i)
  })
})

describe('the reminder tap', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T06:00:00Z'))
    resetStore()
    dispatch.mockClear()
    audit.mockClear()
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
    vi.useRealTimers()
  })

  const child = (id: string, over: Record<string, unknown> = {}) =>
    store.set(`organizations/o1/children/${id}`, {
      assigned: true,
      name: id.toUpperCase(),
      branchId: null,
      parentId: `parent-${id}`,
      fee: { amount: 10000, dueDay: 10, from: '2026-10' },
      ...over,
    })
  const remind = () => app.inject({ method: 'POST', url: '/orgs/o1/payments/remind' })

  it('reminds the parent of each child who is behind, with the right message and a key against doubles', async () => {
    child('c1')

    const res = await remind()

    expect(res.json()).toEqual({ ok: true, total: 1, sent: 1, noParent: 0, recently: 0 })
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'parent-c1',
        orgId: 'o1',
        role: 'parent',
        type: 'invoice_overdue',
        category: 'billingUpdates',
        channel: 'both',
        priority: 'high',
        metadata: { orgId: 'o1', parentId: 'parent-c1', childId: 'c1' },
        dedupKey: 'debt_reminder_o1_c1_2026-12-05',
      })
    )
  })

  it('says only the late part is owed: October and November are late, December is not yet', async () => {
    child('c1')
    await remind()
    const [payload] = dispatch.mock.calls[0] as [{ body: string }]
    // two late months of 10 000 (Oct 10, Nov 10); December falls due on the 10th
    // the amount is written with thousands separators of any kind: compare the digits only
    expect(payload.body.replace(/\D/g, '')).toContain('20000')
  })

  it('does not remind a child who owes nothing late, and names those without a parent', async () => {
    child('late')
    child('orphan', { parentId: null })
    child('ontime', { fee: { amount: 10000, dueDay: 28, from: '2026-12' } })
    child('none', { fee: null })

    const res = await remind()

    expect(res.json()).toMatchObject({ total: 2, sent: 1, noParent: 1 })
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it('does not nag: a second tap the same day sends nothing, and three days later it does', async () => {
    child('c1')
    await remind()
    expect(store.get('organizations/o1/children/c1')?.debtRemindedOn).toBe('2026-12-05')

    const again = await remind()
    expect(again.json()).toMatchObject({ sent: 0, recently: 1 })
    expect(dispatch).toHaveBeenCalledTimes(1)

    vi.setSystemTime(new Date('2026-12-08T06:00:00Z'))
    const later = await remind()
    expect(later.json()).toMatchObject({ sent: 1, recently: 0 })
    expect(dispatch).toHaveBeenCalledTimes(2)
  })

  it('writes the tap down, but only when something was sent', async () => {
    child('c1')
    await remind()
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'payments.debt_reminders_sent', actorId: 'admin1' })
    )

    audit.mockClear()
    await remind()
    expect(audit).not.toHaveBeenCalled()
  })

  it('stays within the branch of an admin of one branch', async () => {
    child('mine', { branchId: 'b1' })
    child('other', { branchId: 'b2' })
    member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }

    const res = await remind()

    expect(res.json()).toMatchObject({ total: 1, sent: 1 })
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ userId: 'parent-mine' }))
  })

  it('is for admins only, and with nobody behind it says so and sends nothing', async () => {
    child('ontime', { fee: { amount: 10000, dueDay: 28, from: '2026-12' } })
    expect((await remind()).json()).toMatchObject({ total: 0, sent: 0 })
    expect(dispatch).not.toHaveBeenCalled()

    member = { uid: 's1', role: 'specialist' }
    expect((await remind()).statusCode).toBe(403)
  })
})
