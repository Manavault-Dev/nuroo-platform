import { describe, it, expect } from 'vitest'
import type { InvoiceDoc } from '../invoice.service.js'
import {
  buildInvoicesCsv,
  csvCell,
  formatAmount,
  formatDay,
  isDay,
  parsePeriod,
  periodBounds,
  reportStatus,
  summarizeInvoices,
  todayInOrgTime,
} from '../invoiceReport.js'

const invoice = (over: Partial<InvoiceDoc> = {}): InvoiceDoc => ({
  id: 'i1',
  invoiceId: 'i1',
  orgId: 'o1',
  parentId: 'p1',
  childId: 'c1',
  amount: 5000,
  currency: 'KGS',
  description: 'Ноябрь',
  dueDate: '2026-11-10',
  status: 'pending',
  sourceType: 'monthly_tuition',
  refunds: [],
  createdBy: 'system',
  createdAt: new Date('2026-11-01T06:00:00Z'),
  updatedAt: new Date('2026-11-01T06:00:00Z'),
  paidAmount: 0,
  ledger: false,
  ...over,
})

describe('days and periods', () => {
  it('knows a real calendar day when it sees one', () => {
    expect(isDay('2026-11-30')).toBe(true)
    expect(isDay('2026-02-29')).toBe(false) // not a leap year
    expect(isDay('2026-13-01')).toBe(false)
    expect(isDay('30.11.2026')).toBe(false)
    expect(isDay(undefined)).toBe(false)
  })

  it('accepts a period, and says why it refuses one', () => {
    expect(parsePeriod('2026-11-01', '2026-11-30')).toEqual({
      ok: true,
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(parsePeriod('2026-11-01', '2026-11-01')).toMatchObject({ ok: true })
    expect(parsePeriod('nope', '2026-11-30')).toEqual({ ok: false, reason: 'invalid_date' })
    expect(parsePeriod('2026-12-01', '2026-11-30')).toEqual({ ok: false, reason: 'reversed' })
    expect(parsePeriod('2025-01-01', '2026-12-31')).toEqual({ ok: false, reason: 'too_long' })
  })

  it('allows exactly a year, not a day more', () => {
    expect(parsePeriod('2026-01-01', '2026-12-31')).toMatchObject({ ok: true })
    expect(parsePeriod('2024-01-01', '2024-12-31')).toMatchObject({ ok: true }) // leap year: 366 days
    expect(parsePeriod('2026-01-01', '2027-01-01')).toMatchObject({ ok: true }) // 366 days
    expect(parsePeriod('2026-01-01', '2027-01-02')).toMatchObject({ ok: false }) // 367
  })

  it('a day starts and ends in the organization’s own time, not UTC', () => {
    const { start, end } = periodBounds('2026-11-01', '2026-11-30')
    expect(start.toISOString()).toBe('2026-10-31T18:00:00.000Z') // midnight in Bishkek
    expect(end.toISOString()).toBe('2026-11-30T17:59:59.999Z')
  })

  it('"today" follows Bishkek, which is ahead of UTC', () => {
    expect(todayInOrgTime(new Date('2026-11-30T20:00:00Z'))).toBe('2026-12-01')
    expect(todayInOrgTime(new Date('2026-11-30T05:00:00Z'))).toBe('2026-11-30')
  })
})

describe('where an invoice stands', () => {
  const today = '2026-11-20'
  it('paid stays paid; closed ones never count', () => {
    expect(reportStatus(invoice({ status: 'paid' }), today)).toBe('paid')
    for (const status of ['canceled', 'failed', 'expired'] as const) {
      expect(reportStatus(invoice({ status }), today)).toBe('closed')
    }
  })

  it('an unpaid invoice whose date passed is overdue even if nobody marked it yet', () => {
    expect(reportStatus(invoice({ status: 'pending', dueDate: '2026-11-19' }), today)).toBe(
      'overdue'
    )
    expect(reportStatus(invoice({ status: 'upcoming', dueDate: '2026-11-01' }), today)).toBe(
      'overdue'
    )
    expect(reportStatus(invoice({ status: 'overdue', dueDate: '2026-12-01' }), today)).toBe(
      'overdue'
    )
  })

  it('due today is still expected', () => {
    expect(reportStatus(invoice({ status: 'pending', dueDate: '2026-11-20' }), today)).toBe(
      'expected'
    )
    expect(reportStatus(invoice({ status: 'upcoming', dueDate: '2026-12-01' }), today)).toBe(
      'expected'
    )
  })
})

describe('summarizeInvoices', () => {
  const input = { from: '2026-11-01', to: '2026-11-30', today: '2026-11-20' }

  it('counts money that arrived in the period by the day it was paid, not the day it was due', () => {
    const s = summarizeInvoices(
      [
        invoice({
          status: 'paid',
          dueDate: '2026-10-25',
          paidAt: new Date('2026-11-05T09:00:00Z'),
        }),
        invoice({
          id: 'i2',
          status: 'paid',
          dueDate: '2026-11-10',
          paidAt: new Date('2026-12-02T09:00:00Z'),
        }),
      ],
      input
    )
    expect(s.received).toEqual({ count: 1, amount: 5000 })
  })

  it('counts a payment made late on the last evening of the period, in Bishkek time', () => {
    const s = summarizeInvoices(
      [invoice({ status: 'paid', paidAt: new Date('2026-11-30T17:30:00Z') })], // 23:30 on the 30th
      input
    )
    expect(s.received.count).toBe(1)
    const next = summarizeInvoices(
      [invoice({ status: 'paid', paidAt: new Date('2026-11-30T18:30:00Z') })], // already 1 December
      input
    )
    expect(next.received.count).toBe(0)
  })

  it('expected and overdue are unpaid invoices that fall due in the period', () => {
    const s = summarizeInvoices(
      [
        invoice({ id: 'a', dueDate: '2026-11-25' }), // not yet due
        invoice({ id: 'b', dueDate: '2026-11-05', amount: 3000 }), // late
        invoice({ id: 'c', status: 'overdue', dueDate: '2026-11-02', amount: 2000 }),
        invoice({ id: 'd', dueDate: '2026-12-10' }), // another period
      ],
      input
    )
    expect(s.expected).toEqual({ count: 1, amount: 5000 })
    expect(s.overdue).toEqual({ count: 2, amount: 5000 })
  })

  it('leaves out canceled, failed and expired invoices altogether', () => {
    const s = summarizeInvoices(
      [
        invoice({ id: 'a', status: 'canceled' }),
        invoice({ id: 'b', status: 'failed' }),
        invoice({ id: 'c', status: 'expired' }),
      ],
      input
    )
    expect(s.expected.count + s.overdue.count + s.received.count).toBe(0)
  })

  it('splits the same numbers by what the invoices are for', () => {
    const s = summarizeInvoices(
      [
        invoice({ id: 'a', dueDate: '2026-11-25' }),
        invoice({ id: 'b', sourceType: 'course', dueDate: '2026-11-25', amount: 1000 }),
        invoice({
          id: 'c',
          sourceType: 'course',
          status: 'paid',
          paidAt: new Date('2026-11-10T00:00:00Z'),
          amount: 700,
        }),
      ],
      input
    )
    expect(s.bySource.monthly_tuition?.expected).toEqual({ count: 1, amount: 5000 })
    expect(s.bySource.course?.expected).toEqual({ count: 1, amount: 1000 })
    expect(s.bySource.course?.received).toEqual({ count: 1, amount: 700 })
    expect(s.bySource.booking).toBeUndefined()
  })

  it('counts a refund in the period it was given, whenever the invoice was paid', () => {
    const refund = (id: string, amount: number, at: string) => ({
      id,
      amount,
      reason: 'x',
      method: 'cash' as const,
      at: new Date(at),
      byUid: 'a1',
    })
    const s = summarizeInvoices(
      [
        // paid in October, refunded in part in November: November's refund, not October's income
        invoice({
          id: 'a',
          status: 'paid',
          paidAt: new Date('2026-10-20T00:00:00Z'),
          refunds: [refund('r1', 1200, '2026-11-12T09:00:00Z')],
        }),
        // paid and refunded twice in November, once more in December
        invoice({
          id: 'b',
          sourceType: 'course',
          status: 'paid',
          paidAt: new Date('2026-11-03T00:00:00Z'),
          amount: 3000,
          refunds: [
            refund('r2', 500, '2026-11-05T09:00:00Z'),
            refund('r3', 300, '2026-11-30T17:59:00Z'),
            refund('r4', 100, '2026-12-02T09:00:00Z'),
          ],
        }),
      ],
      input
    )
    expect(s.received).toEqual({ count: 1, amount: 3000 })
    expect(s.refunded).toEqual({ count: 3, amount: 2000 })
    expect(s.bySource.course?.refunded).toEqual({ count: 2, amount: 800 })
    expect(s.bySource.monthly_tuition?.refunded).toEqual({ count: 1, amount: 1200 })
  })

  it('adds cents without floating-point drift', () => {
    const s = summarizeInvoices(
      [
        invoice({ id: 'a', amount: 0.1, dueDate: '2026-11-25' }),
        invoice({ id: 'b', amount: 0.2, dueDate: '2026-11-25' }),
      ],
      input
    )
    expect(s.expected.amount).toBe(0.3)
  })

  it('is all zeros for an empty period', () => {
    const s = summarizeInvoices([], input)
    expect(s).toMatchObject({
      received: { count: 0, amount: 0 },
      expected: { count: 0, amount: 0 },
      overdue: { count: 0, amount: 0 },
    })
  })
})

describe('the CSV file', () => {
  const row = (over: Partial<InvoiceDoc> = {}, names = {}) => ({
    invoice: invoice(over),
    childName: 'Айдана Бекова',
    parentName: 'Бекова Мээрим',
    branchName: 'Центральный',
    ...names,
  })

  it('opens correctly in Russian Excel: a UTF-8 mark, semicolons, Windows line ends, decimal comma', () => {
    const csv = buildInvoicesCsv(
      [row({ status: 'paid', paidAt: new Date('2026-11-05T09:00:00Z'), amount: 5000.5 })],
      'ru'
    )

    expect(csv.charCodeAt(0)).toBe(0xfeff)
    const [header, line] = csv.slice(1).split('\r\n')
    expect(header.split(';')[0]).toBe('Номер счёта')
    expect(line.split(';')).toEqual([
      'i1',
      '01.11.2026',
      '10.11.2026',
      '05.11.2026',
      'Айдана Бекова',
      'Бекова Мээрим',
      'Ноябрь',
      'Ежемесячная оплата',
      '5000,50',
      'KGS',
      'оплачен',
      'Центральный',
      '',
      '',
      '',
      '',
      '',
    ])
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('puts what was refunded, and when, in the last columns', () => {
    const csv = buildInvoicesCsv(
      [
        row({
          status: 'paid',
          paidAt: new Date('2026-11-05T09:00:00Z'),
          amount: 5000,
          refunds: [
            {
              id: 'r1',
              amount: 1500.5,
              reason: 'x',
              method: 'cash',
              at: new Date('2026-11-08T09:00:00Z'),
              byUid: 'a',
            },
          ],
        }),
        row({ status: 'paid', paidAt: new Date('2026-11-05T09:00:00Z') }),
      ],
      'ru'
    )
    const [header, refunded, plain] = csv.slice(1).split('\r\n')
    expect(header.split(';').slice(-2)).toEqual(['Возвращено', 'Дата возврата'])
    expect(refunded.split(';').slice(-2)).toEqual(['1500,50', '08.11.2026'])
    expect(plain.split(';').slice(-2)).toEqual(['', ''])
  })

  it('has an English version, with a decimal point', () => {
    const csv = buildInvoicesCsv([row({ amount: 12.5 })], 'en')
    const [header, line] = csv.slice(1).split('\r\n')
    expect(header.split(';')[0]).toBe('Invoice number')
    expect(line.split(';')[8]).toBe('12.50')
    expect(line.split(';')[10]).toBe('due')
  })

  it('writes just the header for no invoices', () => {
    expect(buildInvoicesCsv([], 'ru').slice(1).split('\r\n')).toHaveLength(2) // header + the closing line end
  })

  it('shows the month an invoice is for', () => {
    const line = buildInvoicesCsv(
      [row({ periodStart: '2026-11-01', periodEnd: '2026-11-30' })],
      'ru'
    )
      .slice(1)
      .split('\r\n')[1]
      .split(';')
    expect(line.slice(-4, -2)).toEqual(['01.11.2026', '30.11.2026'])
  })

  it('keeps a description with a semicolon, a quote or a line break in one cell', () => {
    const csv = buildInvoicesCsv([row({ description: 'Занятия; "йога"\nи танцы' })], 'ru')
    expect(csv).toContain('"Занятия; ""йога""\nи танцы"')
  })

  it('a name that Excel would run as a formula is made harmless', () => {
    const csv = buildInvoicesCsv(
      [row({}, { childName: '=HYPERLINK("http://evil","click")', parentName: '+cmd|calc' })],
      'ru'
    )
    expect(csv).not.toMatch(/;=HYPERLINK/)
    expect(csv).toContain(`'=HYPERLINK`)
    expect(csv).toContain(`'+cmd|calc`)
  })
})

describe('cells and numbers', () => {
  it('quotes only what must be quoted', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('a;b')).toBe('"a;b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('-5')).toBe("'-5")
    expect(csvCell('@home')).toBe("'@home")
    expect(csvCell('')).toBe('')
  })

  it('writes days and amounts the way accountants read them', () => {
    expect(formatDay('2026-12-05')).toBe('05.12.2026')
    expect(formatDay(undefined)).toBe('')
    expect(formatDay('garbage')).toBe('')
    expect(formatAmount(1234.5, 'ru')).toBe('1234,50')
    expect(formatAmount(1234.5, 'en')).toBe('1234.50')
  })
})

describe('the summary read from the payments ledger', () => {
  const event = (over: Record<string, unknown> = {}) => ({
    id: `e${Math.random()}`,
    invoiceId: 'i1',
    childId: 'c1',
    branchId: null,
    date: '2026-11-05',
    amount: 1000,
    method: 'cash' as const,
    source: 'ledger' as const,
    recordedBy: 'a',
    note: null,
    ...over,
  })
  const input = { from: '2026-11-01', to: '2026-11-30', today: '2026-11-15' }

  it('takes "received" from the payments, however they were paid', () => {
    const summary = summarizeInvoices([invoice({ id: 'i1' }), invoice({ id: 'i2' })], input, {
      received: [
        event({ invoiceId: 'i1', amount: 4000, method: 'cash' }),
        event({ invoiceId: 'i2', amount: 6000, method: 'bank_transfer' }),
      ],
      refunds: [],
    })
    expect(summary.received).toEqual({ count: 2, amount: 10000 })
  })

  it('counts an invoice paid in two parts as one invoice, and both parts as money', () => {
    const summary = summarizeInvoices([invoice({ id: 'i1' })], input, {
      received: [event({ amount: 3000 }), event({ amount: 2000, date: '2026-11-20' })],
      refunds: [],
    })
    expect(summary.received).toEqual({ count: 1, amount: 5000 })
  })

  it('takes "refunded" from the refunds, by invoice', () => {
    const summary = summarizeInvoices([invoice({ id: 'i1' })], input, {
      received: [],
      refunds: [
        {
          id: 'r',
          invoiceId: 'i1',
          childId: 'c1',
          branchId: null,
          date: '2026-11-07',
          amount: 300,
        },
      ],
    })
    expect(summary.refunded).toEqual({ count: 1, amount: 300 })
  })

  it("does not count an invoice's own paid status as money when payments are given", () => {
    const summary = summarizeInvoices(
      [invoice({ status: 'paid', paidAt: new Date('2026-11-05T06:00:00Z') })],
      input,
      { received: [], refunds: [] }
    )
    expect(summary.received).toEqual({ count: 0, amount: 0 })
  })

  it('splits received by what the invoices are for', () => {
    const summary = summarizeInvoices(
      [invoice({ id: 'i1', sourceType: 'manual' }), invoice({ id: 'i2' })],
      input,
      {
        received: [
          event({ invoiceId: 'i1', amount: 700 }),
          event({ invoiceId: 'i2', amount: 300 }),
        ],
        refunds: [],
      }
    )
    expect(summary.bySource.manual?.received.amount).toBe(700)
    expect(summary.bySource.monthly_tuition?.received.amount).toBe(300)
  })

  it('expects only what is still owed on a part-paid invoice', () => {
    const summary = summarizeInvoices(
      [
        invoice({
          id: 'i1',
          status: 'pending',
          dueDate: '2026-11-25',
          amount: 10000,
          paidAmount: 4000,
        }),
        invoice({
          id: 'i2',
          status: 'overdue',
          dueDate: '2026-11-05',
          amount: 5000,
          paidAmount: 1000,
        }),
      ],
      input,
      { received: [], refunds: [] }
    )
    expect(summary.expected).toEqual({ count: 1, amount: 6000 })
    expect(summary.overdue).toEqual({ count: 1, amount: 4000 })
  })

  it('still works from invoices alone when no payments are given', () => {
    const summary = summarizeInvoices(
      [invoice({ status: 'paid', paidAt: new Date('2026-11-05T06:00:00Z') })],
      input
    )
    expect(summary.received).toEqual({ count: 1, amount: 5000 })
  })
})
