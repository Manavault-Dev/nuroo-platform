/**
 * "Payment accepted": the parent hears, right away, that the center recorded their payment.
 * It is the receipt in their pocket, and it tells the center's mistakes (a wrong child, a
 * wrong amount) to the one person who can notice them.
 *
 * Sent by the routes where a person records a payment, never from the money logic itself:
 * a push that fails must not undo, or even delay, a payment that was recorded.
 */
import { dispatch } from '../../modules/notifications/notification.service.js'

const money = (amount: number, currency = 'KGS') =>
  `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(amount)} ${currency}`

export interface PaymentReceived {
  orgId: string
  /** the parent with the app; without one there is nobody to tell */
  parentId: string
  childId: string
  childName?: string
  amount: number
  currency?: string
  /** what is still owed after this payment; the line is left out when it is zero */
  stillOwed: number
  /** one per payment, so the same payment is never announced twice */
  key: string
}

export function paymentReceivedMessage(
  p: Pick<PaymentReceived, 'childName' | 'amount' | 'currency' | 'stillOwed'>
) {
  const who = p.childName?.trim()
  const rest =
    p.stillOwed > 0
      ? ` Остаток к оплате: ${money(p.stillOwed, p.currency)}.`
      : ' Задолженности нет.'
  return {
    title: 'Оплата принята',
    body: `${who ? `${who}: ` : ''}получено ${money(p.amount, p.currency)}. Спасибо!${rest}`,
  }
}

/** Tell the parent. Never throws: the payment is already recorded. Returns whether it was sent. */
export async function notifyPaymentReceived(p: PaymentReceived): Promise<boolean> {
  if (!p.parentId) return false
  try {
    const message = paymentReceivedMessage(p)
    await dispatch({
      userId: p.parentId,
      orgId: p.orgId,
      role: 'parent',
      type: 'payment_received',
      category: 'billingUpdates',
      title: message.title,
      body: message.body,
      metadata: { orgId: p.orgId, parentId: p.parentId, childId: p.childId },
      channel: 'both',
      priority: 'normal',
      dedupKey: `payment_received_${p.orgId}_${p.key}`,
    })
    return true
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'payment_received_push_failed',
        orgId: p.orgId,
        error: err instanceof Error ? err.message : String(err),
      })
    )
    return false
  }
}
