/**
 * The reminders as they run: the real service over an in-memory Firestore, with the
 * notification sending replaced by a recorder. What matters is what parents receive.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMemoryDb } from './memoryDb.js'

const sent = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>>, fail: false }))
vi.mock('../../../modules/notifications/notification.service.js', () => ({
  dispatch: vi.fn(async (payload: Record<string, unknown>) => {
    if (sent.fail) throw new Error('push provider down')
    sent.calls.push(payload)
  }),
}))
vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('firebase-admin', () => ({ default: { firestore: { FieldValue: {} } } }))

import { sendInvoiceRemindersForOrg } from '../invoiceReminders.service.js'
import { listInvoiceEvents } from '../invoiceEvents.js'

const { db, store, ts } = createMemoryDb()

// 10:00 on 10 December in Bishkek — the hour the daily job runs
const AT = (day: string) => new Date(`${day}T04:00:00Z`)

function invoice(id: string, over: Record<string, unknown> = {}) {
  store.set(`organizations/o1/invoices/${id}`, {
    orgId: 'o1',
    parentId: `parent-${id}`,
    childId: `child-${id}`,
    amount: 5000,
    currency: 'KGS',
    description: 'Ежемесячный платёж — декабрь',
    dueDate: '2026-12-10',
    status: 'pending',
    paymentUrl: `https://pay/${id}`,
    sourceType: 'monthly_tuition',
    createdBy: 'system',
    createdAt: ts('2026-12-01T00:00:00Z'),
    updatedAt: ts('2026-12-01T00:00:00Z'),
    ...over,
  })
}
const field = (id: string, name: string) => store.get(`organizations/o1/invoices/${id}`)?.[name]

beforeEach(() => {
  store.clear()
  sent.calls.length = 0
  sent.fail = false
  store.set('organizations/o1', { name: 'ABC' })
})

describe('sending reminders', () => {
  it('tells the parent, in the right words, on the due day', async () => {
    invoice('a')

    const result = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(result).toMatchObject({ scanned: 1, sent: 1, errors: 0, disabled: false })
    expect(sent.calls).toHaveLength(1)
    expect(sent.calls[0]).toMatchObject({
      userId: 'parent-a',
      orgId: 'o1',
      role: 'parent',
      type: 'invoice_due',
      category: 'billingUpdates',
      priority: 'high',
      metadata: { orgId: 'o1', parentId: 'parent-a', childId: 'child-a' },
    })
    expect(String(sent.calls[0].title)).toBe('Сегодня срок оплаты')
  })

  it('does not nag about a booking: it is paid when made and released after a day', async () => {
    invoice('a', { sourceType: 'booking', sourceId: 'b1' })

    const result = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(result.sent).toBe(0)
    expect(sent.calls).toHaveLength(0)
  })

  it('does not send the same reminder again when the job runs twice in a day', async () => {
    invoice('a')

    await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })
    const second = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(sent.calls).toHaveLength(1)
    expect(second.sent).toBe(0)
    expect(field('a', 'lastReminderStage')).toBe('due_today')
  })

  it('goes on through the schedule day by day, one message each', async () => {
    invoice('a')
    for (const day of ['07', '08', '09', '10', '11', '12', '13']) {
      await sendInvoiceRemindersForOrg(db, 'o1', { now: AT(`2026-12-${day}`) })
    }

    expect(sent.calls.map((c) => c.title)).toEqual([
      'Скоро срок оплаты',
      'Завтра срок оплаты',
      'Сегодня срок оплаты',
      'Оплата просрочена',
      'Напоминание об оплате',
    ])
  })

  it('stops once the invoice is paid or canceled', async () => {
    invoice('paid', { status: 'paid' })
    invoice('canceled', { status: 'canceled' })

    await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(sent.calls).toHaveLength(0)
  })

  it('reminds about invoices already marked overdue', async () => {
    invoice('late', { status: 'overdue', dueDate: '2026-12-09' })

    await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(sent.calls[0]).toMatchObject({ type: 'invoice_overdue' })
  })

  it('does not remind about an invoice with no way to pay it', async () => {
    invoice('nolink', { paymentUrl: null })

    const result = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(sent.calls).toHaveLength(0)
    expect(result.skippedNoLink).toBe(1)
  })

  it('leaves old forgotten invoices alone', async () => {
    invoice('ancient', { status: 'overdue', dueDate: '2026-10-01' })

    await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(sent.calls).toHaveLength(0)
  })

  it('each parent gets the reminder about their own child’s invoice', async () => {
    invoice('a')
    invoice('b', { parentId: 'parent-b', description: 'Занятия — Тимур' })

    await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(sent.calls.map((c) => c.userId).sort()).toEqual(['parent-a', 'parent-b'])
    expect(String(sent.calls.find((c) => c.userId === 'parent-b')?.body)).toContain(
      'Занятия — Тимур'
    )
  })

  it('writes what was sent into the invoice’s own history', async () => {
    invoice('a')

    await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    const events = await listInvoiceEvents(db, 'o1', 'a')
    expect(events).toEqual([
      expect.objectContaining({
        type: 'reminder_sent',
        cause: 'reminder_schedule',
        actorRole: 'system',
        note: 'due_today',
      }),
    ])
  })

  it('tries again next time when sending failed, instead of marking it as sent', async () => {
    invoice('a')
    sent.fail = true

    const failed = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })
    expect(failed).toMatchObject({ sent: 0, errors: 1 })
    expect(field('a', 'lastReminderStage')).toBeUndefined()

    sent.fail = false
    const retry = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })
    expect(retry.sent).toBe(1)
    expect(sent.calls).toHaveLength(1)
  })

  it('one invoice failing does not stop the others', async () => {
    invoice('a')
    invoice('b')
    let n = 0
    const { dispatch } = await import('../../../modules/notifications/notification.service.js')
    ;(dispatch as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => {
      n++
      throw new Error('boom')
    })

    const result = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(n).toBe(1)
    expect(result).toMatchObject({ sent: 1, errors: 1 })
  })
})

describe('organizations that do not want it, and checking before sending', () => {
  it('an organization can turn reminders off, and nothing goes to its parents', async () => {
    store.set('organizations/o1', { name: 'ABC', billingReminders: { enabled: false } })
    invoice('a')

    const result = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(result).toMatchObject({ disabled: true, sent: 0 })
    expect(sent.calls).toHaveLength(0)
  })

  it('reminders are on unless an organization says otherwise', async () => {
    store.set('organizations/o1', { name: 'ABC', billingReminders: {} })
    invoice('a')

    expect((await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })).sent).toBe(1)
  })

  it('a dry run counts what would go out and changes nothing', async () => {
    invoice('a')
    invoice('b')

    const result = await sendInvoiceRemindersForOrg(db, 'o1', {
      now: AT('2026-12-10'),
      dryRun: true,
    })

    expect(result.sent).toBe(2)
    expect(sent.calls).toHaveLength(0)
    expect(field('a', 'lastReminderStage')).toBeUndefined()
    expect(await listInvoiceEvents(db, 'o1', 'a')).toHaveLength(0)
  })
})

describe('payment links that do not work', () => {
  it('does not send a parent to a link the provider says is dead, and says why it held back', async () => {
    invoice('a')
    store.set('paymentIncidents/payment_link_dead__o1__a', {
      kind: 'payment_link_dead',
      invoiceId: 'a',
      orgId: 'o1',
      resolved: false,
      createdAt: ts('2026-12-09T00:00:00Z'),
    })

    const result = await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(sent.calls).toHaveLength(0)
    expect(result.skippedDeadLink).toBe(1)
  })

  it('reminds again once the problem is resolved', async () => {
    invoice('a')
    store.set('paymentIncidents/payment_link_dead__o1__a', {
      kind: 'payment_link_dead',
      invoiceId: 'a',
      orgId: 'o1',
      resolved: true,
      createdAt: ts('2026-12-09T00:00:00Z'),
    })

    await sendInvoiceRemindersForOrg(db, 'o1', { now: AT('2026-12-10') })

    expect(sent.calls).toHaveLength(1)
  })
})
