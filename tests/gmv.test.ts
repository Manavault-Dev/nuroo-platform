import { describe, it, expect } from 'vitest'
import type { InvoiceSummary } from '@/lib/b2b/api'
import { gmvOf } from '@/lib/b2b/gmv'

const b = (count: number, amount: number) => ({ count, amount })
const zero = b(0, 0)

const summary = (over: Partial<InvoiceSummary> = {}): InvoiceSummary => ({
  from: '2026-12-01',
  to: '2026-12-31',
  received: zero,
  expected: zero,
  overdue: zero,
  refunded: zero,
  bySource: {},
  ...over,
})

describe('turnover', () => {
  it('is what came in less what was given back, by source, biggest first', () => {
    const gmv = gmvOf(
      summary({
        received: b(5, 9000),
        refunded: b(1, 1500),
        bySource: {
          monthly_tuition: { received: b(2, 5000), expected: zero, overdue: zero, refunded: zero },
          booking: { received: b(3, 4000), expected: zero, overdue: zero, refunded: b(1, 1500) },
        },
      })
    )

    expect(gmv.net).toBe(7500)
    expect(gmv.rows.map((r) => [r.source, r.net])).toEqual([
      ['monthly_tuition', 5000],
      ['booking', 2500],
    ])
    expect(gmv.rows[1]).toMatchObject({ received: 4000, refunded: 1500, payments: 3 })
  })

  it('does not count what is only expected or overdue', () => {
    const gmv = gmvOf(
      summary({
        received: b(1, 1000),
        bySource: {
          course: { received: zero, expected: b(4, 20000), overdue: b(1, 3000), refunded: zero },
          booking: { received: b(1, 1000), expected: zero, overdue: zero, refunded: zero },
        },
      })
    )
    expect(gmv.net).toBe(1000)
    expect(gmv.rows.map((r) => r.source)).toEqual(['booking'])
  })

  it('shows a refund of an earlier payment as money out of this period', () => {
    const gmv = gmvOf(
      summary({
        refunded: b(1, 700),
        bySource: {
          booking: { received: zero, expected: zero, overdue: zero, refunded: b(1, 700) },
        },
      })
    )
    expect(gmv.net).toBe(-700)
    expect(gmv.rows[0]).toMatchObject({ source: 'booking', net: -700 })
  })

  it('is empty for a quiet period and reads an older server answer without refunds', () => {
    expect(gmvOf(summary())).toEqual({ net: 0, received: 0, refunded: 0, rows: [] })
    const old = summary({ refunded: undefined as never })
    expect(gmvOf(old).net).toBe(0)
  })

  it('adds cents without drift', () => {
    const gmv = gmvOf(summary({ received: b(2, 0.3), refunded: b(1, 0.1) }))
    expect(gmv.net).toBe(0.2)
  })
})
