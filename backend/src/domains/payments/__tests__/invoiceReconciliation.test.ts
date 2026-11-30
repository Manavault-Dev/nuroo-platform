import { describe, it, expect } from 'vitest'
import { classify } from '../invoiceReconciliation.js'

describe('what we think vs what Finik says', () => {
  it('agrees when both say waiting, or both say paid', () => {
    expect(classify('pending', 'pending')).toBe('match')
    expect(classify('overdue', 'pending')).toBe('match')
    expect(classify('paid', 'paid')).toBe('match')
  })

  it('a payment Finik has but we missed is recorded', () => {
    expect(classify('pending', 'paid')).toBe('paid_at_provider')
    expect(classify('overdue', 'paid')).toBe('paid_at_provider')
  })

  it('an invoice we call paid that Finik says never went through is for a person, not a program', () => {
    expect(classify('paid', 'failed')).toBe('not_paid_at_provider')
    expect(classify('paid', 'expired')).toBe('not_paid_at_provider')
    expect(classify('paid', 'canceled')).toBe('not_paid_at_provider')
  })

  it('"pending" from Finik is not proof that a paid invoice is wrong', () => {
    // Finik reads any status it does not know as pending: that must not raise an alarm
    expect(classify('paid', 'pending')).toBe('inconclusive')
  })

  it('an unpaid invoice whose payment can no longer be made has a dead link', () => {
    expect(classify('pending', 'expired')).toBe('link_dead')
    expect(classify('overdue', 'canceled')).toBe('link_dead')
    expect(classify('pending', 'failed')).toBe('link_dead')
  })

  it('leaves alone what was closed on our side', () => {
    for (const ours of ['canceled', 'failed', 'expired', 'upcoming'] as const) {
      for (const provider of ['paid', 'pending', 'failed'] as const) {
        expect(classify(ours, provider)).toBe('inconclusive')
      }
    }
  })
})
