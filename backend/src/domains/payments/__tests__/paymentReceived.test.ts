/**
 * "Payment accepted": what the parent reads, and that a failing push never matters to the payment.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

const sent = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>>, fail: false }))
vi.mock('../../../modules/notifications/notification.service.js', () => ({
  dispatch: vi.fn(async (payload: Record<string, unknown>) => {
    if (sent.fail) throw new Error('push provider down')
    sent.calls.push(payload)
  }),
}))

import { notifyPaymentReceived, paymentReceivedMessage } from '../paymentReceived.js'

const base = {
  orgId: 'o1',
  parentId: 'p1',
  childId: 'c1',
  childName: 'Айлин',
  amount: 5000,
  stillOwed: 0,
  key: 'pay1',
}

beforeEach(() => {
  sent.calls.length = 0
  sent.fail = false
})

describe('what the parent reads', () => {
  it('names the child, the amount, and says nothing is owed when it is all paid', () => {
    const m = paymentReceivedMessage({ childName: 'Айлин', amount: 5000, stillOwed: 0 })
    expect(m.title).toBe('Оплата принята')
    expect(m.body.replace(/\s/g, ' ')).toBe(
      'Айлин: получено 5 000 KGS. Спасибо! Задолженности нет.'
    )
  })

  it('says what is left when it was only a part', () => {
    const m = paymentReceivedMessage({ childName: 'Айлин', amount: 2000, stillOwed: 3000 })
    expect(m.body.replace(/\s/g, ' ')).toContain('Остаток к оплате: 3 000 KGS.')
  })

  it('works without a name', () => {
    expect(paymentReceivedMessage({ amount: 100, stillOwed: 0 }).body).toMatch(/^получено 100 KGS/)
  })
})

describe('sending', () => {
  it('goes to the parent as a billing notification the app can show', async () => {
    expect(await notifyPaymentReceived(base)).toBe(true)

    expect(sent.calls).toEqual([
      expect.objectContaining({
        userId: 'p1',
        orgId: 'o1',
        role: 'parent',
        type: 'payment_received',
        category: 'billingUpdates',
        channel: 'both',
        dedupKey: 'payment_received_o1_pay1',
        metadata: { orgId: 'o1', parentId: 'p1', childId: 'c1' },
      }),
    ])
  })

  it('has nobody to tell when no parent is linked', async () => {
    expect(await notifyPaymentReceived({ ...base, parentId: '' })).toBe(false)
    expect(sent.calls).toHaveLength(0)
  })

  it('never throws: the payment is already recorded', async () => {
    sent.fail = true
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(notifyPaymentReceived(base)).resolves.toBe(false)

    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })
})
