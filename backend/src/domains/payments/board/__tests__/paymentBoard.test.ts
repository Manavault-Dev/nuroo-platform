import { describe, it, expect } from 'vitest'
import type { InvoiceDoc } from '../../invoice.service.js'
import { buildBoard, monthOfInvoice, type BoardChild } from '../paymentBoard.js'

const TODAY = '2026-12-05'
let n = 0
const inv = (over: Record<string, unknown> = {}) =>
  ({
    id: `i${++n}`,
    childId: 'c1',
    amount: 10000,
    status: 'pending',
    sourceType: 'monthly_tuition',
    dueDate: '2026-12-10',
    periodStart: '2026-12-01',
    paidAmount: 0,
    ...over,
  }) as InvoiceDoc
const child = (
  id: string,
  name = id,
  plan: BoardChild['plan'] = { amount: 10000, dueDay: 10 }
): BoardChild => ({
  id,
  name,
  parentId: null,
  branchId: null,
  plan,
})
const board = (children: BoardChild[], invoices: InvoiceDoc[], month = '2026-12') =>
  buildBoard({ children, invoices, month, today: TODAY })
const row = (b: ReturnType<typeof board>, id: string) => b.rows.find((r) => r.childId === id)!

describe('which month an invoice is for', () => {
  it('is its billing period, or else the month it falls due', () => {
    expect(monthOfInvoice({ periodStart: '2026-12-01', dueDate: '2027-01-05' })).toBe('2026-12')
    expect(monthOfInvoice({ periodStart: undefined, dueDate: '2026-11-20' })).toBe('2026-11')
  })
})

describe('where a child stands', () => {
  it('is pending while nothing is paid and the day has not come', () => {
    const r = row(board([child('c1')], [inv()]), 'c1')
    expect(r.state).toBe('pending')
    expect(r.month).toMatchObject({ charged: 10000, paid: 0, remaining: 10000 })
    expect(r.debt).toEqual({ total: 10000, overdue: 0 })
  })

  it('is partial once a part is paid and the day has not come', () => {
    const r = row(board([child('c1')], [inv({ paidAmount: 4000 })]), 'c1')
    expect(r.state).toBe('partial')
    expect(r.month).toMatchObject({ paid: 4000, remaining: 6000 })
  })

  it('is overdue when the day has passed, even if a part was paid', () => {
    const r = row(board([child('c1')], [inv({ dueDate: '2026-12-01', paidAmount: 4000 })]), 'c1')
    expect(r.state).toBe('overdue')
    expect(r.debt).toEqual({ total: 6000, overdue: 6000 })
  })

  it('is paid when nothing is left', () => {
    const r = row(board([child('c1')], [inv({ status: 'paid', paidAmount: 10000 })]), 'c1')
    expect(r.state).toBe('paid')
    expect(r.debt.total).toBe(0)
  })

  it('is "none" when the month asks nothing: no plan, or set to zero', () => {
    expect(row(board([child('c1', 'c1', null)], []), 'c1').state).toBe('none')
    expect(row(board([child('c1')], [inv({ amount: 0, status: 'paid' })]), 'c1').state).toBe('none')
  })

  it('is "none" for a month before anything was charged, though earlier history exists', () => {
    const r = row(
      board(
        [child('c1')],
        [
          inv({
            periodStart: '2026-10-01',
            dueDate: '2026-10-10',
            status: 'paid',
            paidAmount: 10000,
          }),
        ]
      ),
      'c1'
    )
    expect(r.state).toBe('none')
  })
})

describe('what is owed', () => {
  it('includes earlier months: an October debt still shows in December', () => {
    const r = row(
      board(
        [child('c1')],
        [
          inv({ periodStart: '2026-10-01', dueDate: '2026-10-10', status: 'overdue' }),
          inv({ periodStart: '2026-12-01', dueDate: '2026-12-10' }),
        ]
      ),
      'c1'
    )
    expect(r.debt).toEqual({ total: 20000, overdue: 10000 })
    expect(r.state).toBe('overdue')
    // this month's own numbers are only this month's
    expect(r.month).toMatchObject({ charged: 10000, remaining: 10000 })
  })

  it('leaves out months after the one on screen', () => {
    const r = row(
      board(
        [child('c1')],
        [inv({ periodStart: '2027-01-01', dueDate: '2027-01-10', status: 'upcoming' })]
      ),
      'c1'
    )
    expect(r.debt.total).toBe(0)
  })

  it('lists what is owed oldest first, which is where the next payment goes', () => {
    const r = row(
      board(
        [child('c1')],
        [
          inv({ id: 'dec', periodStart: '2026-12-01', dueDate: '2026-12-10' }),
          inv({ id: 'oct', periodStart: '2026-10-01', dueDate: '2026-10-10' }),
          inv({
            id: 'nov',
            periodStart: '2026-11-01',
            dueDate: '2026-11-10',
            paidAmount: 10000,
            status: 'paid',
          }),
        ]
      ),
      'c1'
    )
    expect(r.owing.map((i) => i.id)).toEqual(['oct', 'dec'])
  })

  it('does not count canceled, expired or failed invoices, nor bookings and courses', () => {
    const r = row(
      board(
        [child('c1')],
        [
          inv({ status: 'canceled' }),
          inv({ status: 'expired' }),
          inv({ status: 'failed' }),
          inv({ sourceType: 'booking' }),
          inv({ sourceType: 'course' }),
        ]
      ),
      'c1'
    )
    expect(r.debt.total).toBe(0)
    expect(r.state).toBe('none')
  })

  it('marks which charges the plan made', () => {
    const r = row(board([child('c1')], [inv({ id: 'fee_c1_2026-12' })]), 'c1')
    expect(r.owing[0].fromPlan).toBe(true)
    expect(row(board([child('c1')], [inv({ id: 'abc' })]), 'c1').owing[0].fromPlan).toBe(false)
  })
})

describe('the board as a whole', () => {
  const data = () =>
    board(
      [
        child('paid', 'Айя'),
        child('late', 'Бек'),
        child('part', 'Вика'),
        child('wait', 'Гуля'),
        child('none', 'Дана', null),
      ],
      [
        inv({ childId: 'paid', status: 'paid', paidAmount: 10000 }),
        inv({ childId: 'late', dueDate: '2026-12-01' }),
        inv({ childId: 'part', paidAmount: 3000 }),
        inv({ childId: 'wait' }),
      ]
    )

  it('puts those who owe first, the late ones at the top', () => {
    expect(data().rows.map((r) => r.state)).toEqual([
      'overdue',
      'partial',
      'pending',
      'paid',
      'none',
    ])
  })

  it('adds up what is asked, what came in and what is owed', () => {
    expect(data().totals).toMatchObject({
      expected: 40000,
      received: 13000,
      debt: 27000,
      overdue: 10000,
      counts: { paid: 1, partial: 1, overdue: 1, pending: 1, none: 1 },
    })
  })

  it('adds money without float drift', () => {
    const b = board(
      [child('a'), child('b')],
      [inv({ childId: 'a', amount: 0.1 }), inv({ childId: 'b', amount: 0.2 })]
    )
    expect(b.totals.expected).toBe(0.3)
    expect(b.totals.debt).toBe(0.3)
  })

  it('is empty for an organization with no children', () => {
    expect(board([], [])).toMatchObject({ rows: [], totals: { expected: 0, debt: 0 } })
  })
})
