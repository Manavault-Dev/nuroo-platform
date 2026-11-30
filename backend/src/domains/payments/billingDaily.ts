import type { Firestore } from 'firebase-admin/firestore'
import { markOverdueInvoicesForOrg } from './invoiceGeneration.service.js'
import { sendInvoiceRemindersForOrg } from './invoiceReminders.service.js'
import { reconcileOrgInvoices } from './invoiceReconciliation.service.js'
import { hasFeature } from './planLimits.js'

export interface DailyBillingResult {
  orgsChecked: number
  orgsWithoutFinance: number
  overdueMarked: number
  remindersSent: number
  remindersDisabledOrgs: number
  /** payments Finik confirmed that we had missed, now recorded */
  paymentsRecovered: number
  /** invoices that did not agree with the provider (recovered ones included) */
  reconciliationDiscrepancies: number
  /** new problems opened for a person */
  newIncidents: number
  errors: number
  /** the run stopped at its time limit; the rest is picked up tomorrow */
  partial: boolean
  dryRun: boolean
}

/**
 * The once-a-day billing run for every organization: invoices whose date has passed become
 * overdue, then each parent gets the reminder due today (see invoiceReminders). Before both,
 * our invoices are compared with the payment provider (see invoiceReconciliation). One
 * organization failing never stops the others. Everything here is safe to repeat.
 *
 * It does NOT create the month's invoices: that is still an organization's own decision.
 */
export async function runDailyBilling(
  db: Firestore,
  opts: { now?: Date; dryRun?: boolean; deadlineMs?: number } = {}
): Promise<DailyBillingResult> {
  const { now = new Date(), dryRun = false, deadlineMs = 240_000 } = opts
  const started = Date.now()
  const result: DailyBillingResult = {
    orgsChecked: 0,
    orgsWithoutFinance: 0,
    overdueMarked: 0,
    remindersSent: 0,
    remindersDisabledOrgs: 0,
    paymentsRecovered: 0,
    reconciliationDiscrepancies: 0,
    newIncidents: 0,
    errors: 0,
    partial: false,
    dryRun,
  }

  // Only the ids: this must stay cheap with many organizations.
  const orgs = await db.collection('organizations').select().get()
  const ids = orgs.docs.map((d) => d.id)

  const CONCURRENCY = 5
  for (let i = 0; i < ids.length; i += CONCURRENCY) {
    if (Date.now() - started > deadlineMs) {
      result.partial = true
      break
    }
    await Promise.all(
      ids.slice(i, i + CONCURRENCY).map(async (orgId) => {
        try {
          if (!(await hasFeature(orgId, 'finance'))) {
            result.orgsWithoutFinance++
            return
          }
          result.orgsChecked++

          // First: a payment Finik confirmed that we never heard about must be recorded
          // before anyone is told to pay it.
          const reconciliation = await reconcileOrgInvoices(db, orgId, { now, apply: !dryRun })
          result.paymentsRecovered += reconciliation.healed
          result.reconciliationDiscrepancies += reconciliation.discrepancies.length
          result.newIncidents += reconciliation.newIncidents
          result.errors += reconciliation.errors

          if (!dryRun) {
            // Await first, add after: `x += await y` reads x BEFORE waiting, and organizations
            // run side by side, so counts would be lost.
            const { marked } = await markOverdueInvoicesForOrg(db, orgId, now)
            result.overdueMarked += marked
          }
          const reminders = await sendInvoiceRemindersForOrg(db, orgId, { now, dryRun })
          result.remindersSent += reminders.sent
          result.errors += reminders.errors
          if (reminders.disabled) result.remindersDisabledOrgs++
        } catch (err) {
          result.errors++
          console.error(
            JSON.stringify({
              event: 'daily_billing_org_failed',
              orgId,
              error: err instanceof Error ? err.message : String(err),
            })
          )
        }
      })
    )
  }
  return result
}
