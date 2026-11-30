import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMemoryDb } from './memoryDb.js'

vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('firebase-admin', () => ({
  default: { firestore: { FieldValue: { serverTimestamp: () => new Date() } } },
}))
vi.mock('../providers/registry.js', () => ({ getOrgPaymentProvider: async () => null }))

const { db, store, ts } = createMemoryDb()
const { recordRefund, RefundRejectedError } = await import('../invoiceRefund.service.js')
const { InvoiceNotFoundError } = await import('../invoice.service.js')
const { listInvoiceEvents } = await import('../invoiceEvents.js')

const path = 'organizations/o1/invoices/inv1'
const input = (over: Record<string, unknown> = {}) => ({
  requestId: 'req-00000001',
  amount: 1500,
  reason: 'Занятие отменено',
  method: 'cash' as const,
  actorId: 'admin1',
  ...over,
})

describe('recording a refund', () => {
  beforeEach(() => {
    store.clear()
    store.set(path, {
      orgId: 'o1',
      parentId: 'p1',
      childId: 'c1',
      amount: 5000,
      currency: 'KGS',
      description: 'Декабрь',
      dueDate: '2026-12-10',
      status: 'paid',
      paidAt: ts('2026-12-05T10:00:00Z'),
      createdBy: 'system',
      createdAt: ts('2026-12-01T00:00:00Z'),
      updatedAt: ts('2026-12-01T00:00:00Z'),
    })
  })

  it('keeps the invoice paid, adds the refund, and writes it to the history', async () => {
    const { invoice, duplicate } = await recordRefund(db, 'o1', 'inv1', input())

    expect(duplicate).toBe(false)
    expect(invoice.status).toBe('paid')
    expect(invoice.refunds).toHaveLength(1)
    expect(invoice.refunds[0]).toMatchObject({ amount: 1500, method: 'cash', byUid: 'admin1' })
    expect((store.get(path) as { status: string }).status).toBe('paid')
    expect((store.get(path) as { lastRefundAt: unknown }).lastRefundAt).toBeTruthy()

    const events = await listInvoiceEvents(db, 'o1', 'inv1')
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      type: 'refunded',
      cause: 'staff_refund',
      actorId: 'admin1',
      amount: 1500,
    })
    expect(events[0].note).toContain('Занятие отменено')
  })

  it('records one refund when the same request arrives twice (a double click)', async () => {
    await recordRefund(db, 'o1', 'inv1', input())
    const again = await recordRefund(db, 'o1', 'inv1', input())

    expect(again.duplicate).toBe(true)
    expect(again.invoice.refunds).toHaveLength(1)
    expect(await listInvoiceEvents(db, 'o1', 'inv1')).toHaveLength(1)
  })

  it('allows several partial refunds, and stops at what was paid', async () => {
    await recordRefund(db, 'o1', 'inv1', input({ requestId: 'req-00000001', amount: 3000 }))
    await recordRefund(db, 'o1', 'inv1', input({ requestId: 'req-00000002', amount: 2000 }))

    await expect(
      recordRefund(db, 'o1', 'inv1', input({ requestId: 'req-00000003', amount: 0.01 }))
    ).rejects.toMatchObject({ code: 'EXCEEDS_PAID', left: 0 })
  })

  it('cannot give back more than was paid when two refunds arrive at once', async () => {
    const results = await Promise.allSettled([
      recordRefund(db, 'o1', 'inv1', input({ requestId: 'req-0000000a', amount: 3000 })),
      recordRefund(db, 'o1', 'inv1', input({ requestId: 'req-0000000b', amount: 3000 })),
    ])

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toBeInstanceOf(RefundRejectedError)
    const refunds = (store.get(path) as { refunds: Array<{ amount: number }> }).refunds
    expect(refunds.reduce((s, r) => s + r.amount, 0)).toBe(3000)
    expect(await listInvoiceEvents(db, 'o1', 'inv1')).toHaveLength(1)
  })

  it('refuses an invoice that is not paid, and leaves no trace', async () => {
    store.set(path, { ...(store.get(path) as object), status: 'pending' })

    await expect(recordRefund(db, 'o1', 'inv1', input())).rejects.toMatchObject({
      code: 'NOT_PAID',
    })
    expect((store.get(path) as { refunds?: unknown }).refunds).toBeUndefined()
    expect(await listInvoiceEvents(db, 'o1', 'inv1')).toHaveLength(0)
  })

  it('does not find an invoice of another organization or one that does not exist', async () => {
    await expect(recordRefund(db, 'o1', 'nope', input())).rejects.toBeInstanceOf(
      InvoiceNotFoundError
    )
    store.set('organizations/o2/invoices/inv1', {
      ...(store.get(path) as object),
      orgId: 'o1', // filed under o2 but claiming o1: never trust it
    })
    await expect(recordRefund(db, 'o2', 'inv1', input())).rejects.toBeInstanceOf(
      InvoiceNotFoundError
    )
  })
})
