import { describe, it, expect } from 'vitest'
import { buildReceipt, receiptNumber } from '../invoiceReceipt.js'
import type { InvoiceDoc } from '../invoice.service.js'

const invoice = (over: Partial<InvoiceDoc> = {}): InvoiceDoc => ({
  id: 'abcDEF123456',
  invoiceId: 'abcDEF123456',
  orgId: 'o1',
  parentId: 'p1',
  childId: 'c1',
  amount: 5000,
  currency: 'KGS',
  description: 'Декабрь',
  dueDate: '2026-12-10',
  status: 'paid',
  sourceType: 'monthly_tuition',
  refunds: [],
  createdBy: 'system',
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
  paidAt: new Date('2026-12-05T10:00:00Z'),
  paidAmount: 5000,
  ledger: false,
  ...over,
})

describe('receipt number', () => {
  it('is the month paid, in the organization’s time, and the end of the invoice id', () => {
    expect(receiptNumber('abcDEF123456', new Date('2026-12-05T10:00:00Z'))).toBe('NP-202612-123456')
    // 31 Dec 20:00 UTC is already 1 Jan in Bishkek
    expect(receiptNumber('abcDEF123456', new Date('2026-12-31T20:00:00Z'))).toBe('NP-202701-123456')
  })

  it('is the same every time it is asked for', () => {
    const paidAt = new Date('2026-12-05T10:00:00Z')
    expect(receiptNumber('x1y2z3w4', paidAt)).toBe(receiptNumber('x1y2z3w4', paidAt))
  })
})

describe('receipt', () => {
  const names = { orgName: 'Радуга', parentName: 'Мээрим', childName: 'Айдана' }

  it('says it is not a fiscal receipt', () => {
    expect(buildReceipt({ invoice: invoice(), ...names }).fiscal).toBe(false)
  })

  it('nets refunds off the amount and leaves out who recorded them and why', () => {
    const receipt = buildReceipt({
      invoice: invoice({
        refunds: [
          {
            id: 'r1',
            amount: 1000,
            reason: 'internal reason',
            method: 'cash',
            at: new Date('2026-12-06T10:00:00Z'),
            byUid: 'admin1',
          },
        ],
      }),
      ...names,
    })

    expect(receipt.refundedTotal).toBe(1000)
    expect(receipt.netAmount).toBe(4000)
    expect(receipt.refunds).toEqual([
      { id: 'r1', amount: 1000, method: 'cash', at: '2026-12-06T10:00:00.000Z' },
    ])
    expect(JSON.stringify(receipt)).not.toContain('internal reason')
  })
})
