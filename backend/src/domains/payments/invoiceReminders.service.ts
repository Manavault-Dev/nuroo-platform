import type { Firestore } from 'firebase-admin/firestore'
import { dispatch } from '../../modules/notifications/notification.service.js'
import { docToInvoice } from './invoice.service.js'
import { recordInvoiceEvent } from './invoiceEvents.js'
import { listOpenIncidents } from './paymentIncidents.js'
import { isHandPaid, nextReminder, reminderMessage } from './invoiceReminders.js'
import { remainingOf } from './invoicePayments.js'
import { todayInOrgTime } from './invoiceReport.js'
import { daysBetween } from '../expenses/recurrence.js'
import { REMIND_EVERY_DAYS } from './board/debtReminders.js'

export interface ReminderRunResult {
  orgId: string
  /** invoices that could still be reminded about */
  scanned: number
  /** reminders sent (or, in a dry run, that would be) */
  sent: number
  /** the organization turned reminders off */
  disabled: boolean
  /** invoices without a payment link that nobody collects by hand either: nothing to remind about */
  skippedNoLink: number
  /** charges collected by hand whose child has no parent with the app: the center has to tell them */
  skippedNoParent: number
  /** charges collected by hand whose family was reminded in the last few days (by the button, or here) */
  skippedRecently: number
  /** invoices whose payment link is known not to work: not worth sending parents to */
  skippedDeadLink: number
  errors: number
}

/** Organizations remind by default; an organization that prefers calls can turn it off. */
export async function remindersEnabled(db: Firestore, orgId: string): Promise<boolean> {
  const snap = await db.doc(`organizations/${orgId}`).get()
  return snap.data()?.billingReminders?.enabled !== false
}

/**
 * Sends today's payment reminders for one organization. Safe to run many times a day: a
 * stage is written on the invoice after it is sent and never sent twice.
 *
 * `dryRun` counts what would go out without sending or writing anything, so a new
 * deployment can be checked before parents hear from it.
 */
export async function sendInvoiceRemindersForOrg(
  db: Firestore,
  orgId: string,
  opts: { now?: Date; dryRun?: boolean } = {}
): Promise<ReminderRunResult> {
  const { now = new Date(), dryRun = false } = opts
  const result: ReminderRunResult = {
    orgId,
    scanned: 0,
    sent: 0,
    disabled: false,
    skippedNoLink: 0,
    skippedNoParent: 0,
    skippedRecently: 0,
    skippedDeadLink: 0,
    errors: 0,
  }

  if (!(await remindersEnabled(db, orgId))) {
    result.disabled = true
    return result
  }

  const today = todayInOrgTime(now)
  const base = db.collection(`organizations/${orgId}/invoices`)
  const [pending, overdue] = await Promise.all([
    base.where('status', '==', 'pending').get(),
    base.where('status', '==', 'overdue').get(),
  ])

  // A payment link the provider says no longer works must not be sent to parents.
  const deadLinks = new Set(
    (dryRun ? [] : await listOpenIncidents(db, orgId))
      .filter((i) => i.kind === 'payment_link_dead' || i.kind === 'unknown_at_provider')
      .map((i) => i.invoiceId)
  )

  for (const doc of [...pending.docs, ...overdue.docs]) {
    const data = doc.data()
    result.scanned++
    const invoice = docToInvoice(doc)
    // A booking is paid when it is made and released after a day: reminders would only nag.
    if (invoice.sourceType === 'booking') continue

    const lastReminderStage = (data.lastReminderStage as string | undefined) ?? null
    const handPaid = isHandPaid(invoice)
    if (!data.paymentUrl && !handPaid) {
      result.skippedNoLink++
      continue
    }

    if (deadLinks.has(doc.id)) {
      result.skippedDeadLink++
      continue
    }

    const stage = nextReminder({ ...invoice, lastReminderStage }, today)
    if (!stage) continue

    // A charge paid by hand has no link to follow, so the message must reach a real person who
    // has not just been reminded (the "remind debtors" button writes the same day on the child).
    let childRef: ReturnType<Firestore['doc']> | null = null
    if (handPaid) {
      if (!invoice.parentId) {
        result.skippedNoParent++
        continue
      }
      childRef = invoice.childId
        ? db.doc(`organizations/${orgId}/children/${invoice.childId}`)
        : null
      const on = childRef ? (await childRef.get()).data()?.debtRemindedOn : null
      if (typeof on === 'string' && daysBetween(on, today) < REMIND_EVERY_DAYS) {
        result.skippedRecently++
        continue
      }
    }

    if (dryRun) {
      result.sent++
      continue
    }

    try {
      // What the parent still owes, not the whole charge: a part may already be paid.
      const message = handPaid
        ? reminderMessage(stage, { ...invoice, amount: remainingOf(invoice) }, false)
        : reminderMessage(stage, invoice)
      await dispatch({
        userId: invoice.parentId,
        orgId,
        role: 'parent',
        type: message.type,
        category: 'billingUpdates',
        title: message.title,
        body: message.body,
        metadata: { orgId, parentId: invoice.parentId, childId: invoice.childId },
        channel: 'both',
        priority: message.priority,
        dedupKey: `invoice_reminder_${invoice.invoiceId}_${stage.id}`,
      })
      await doc.ref.update({ lastReminderStage: stage.id, lastReminderAt: now })
      if (handPaid && childRef) await childRef.set({ debtRemindedOn: today }, { merge: true })
      await recordInvoiceEvent(db, orgId, invoice.invoiceId, {
        type: 'reminder_sent',
        cause: 'reminder_schedule',
        actorRole: 'system',
        note: stage.id,
      })
      result.sent++
    } catch (err) {
      result.errors++
      console.error(
        JSON.stringify({
          event: 'invoice_reminder_failed',
          orgId,
          invoiceId: invoice.invoiceId,
          error: err instanceof Error ? err.message : String(err),
        })
      )
    }
  }

  return result
}
