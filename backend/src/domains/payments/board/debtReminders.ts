/**
 * "Remind the debtors": one tap sends the parents of children who are behind a message in the
 * app. The administrator decides to send it; nothing goes out on its own.
 *
 * Who is reminded: a child with a debt whose day has passed, whose parent has the app (a child
 * without a linked parent cannot be reached: the administrator is told), and who was not
 * reminded in the last few days, so a second tap does not nag the same family.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { dispatch } from '../../../modules/notifications/notification.service.js'
import type { CreateNotificationPayload } from '../../../modules/notifications/notification.types.js'
import { daysBetween } from '../../expenses/recurrence.js'
import { loadBoard } from './boardService.js'
import type { BoardRow } from './paymentBoard.js'

/** A family is not reminded again within this many days. */
export const REMIND_EVERY_DAYS = 3

export interface DebtReminderPlan {
  send: BoardRow[]
  /** behind, but no parent with the app is linked: the administrator has to tell them */
  noParent: BoardRow[]
  /** reminded within the last few days */
  recently: BoardRow[]
}

/** Split the children who are behind into those to remind now, and those who cannot be or need not be. */
export function planDebtReminders(
  rows: BoardRow[],
  remindedOn: ReadonlyMap<string, string | null>,
  today: string
): DebtReminderPlan {
  const plan: DebtReminderPlan = { send: [], noParent: [], recently: [] }
  for (const row of rows) {
    if (row.debt.overdue <= 0) continue
    if (!row.parentId) {
      plan.noParent.push(row)
      continue
    }
    const last = remindedOn.get(row.childId)
    if (last && daysBetween(last, today) < REMIND_EVERY_DAYS) {
      plan.recently.push(row)
      continue
    }
    plan.send.push(row)
  }
  return plan
}

const money = (value: number) =>
  `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value)} KGS`

/** What the parent reads. It names the child (a parent may have two) and carries no payment link. */
export function debtReminderMessage(row: Pick<BoardRow, 'name' | 'debt'>): {
  title: string
  body: string
} {
  const who = row.name.trim()
  return {
    title: 'Напоминание об оплате',
    body: `${who ? `${who}: ` : ''}просрочена оплата ${money(row.debt.overdue)}. Пожалуйста, оплатите в ближайшее время. Если вы уже оплатили, сообщите администратору.`,
  }
}

export interface RemindResult {
  /** children who owe something overdue */
  total: number
  sent: number
  noParent: number
  recently: number
}

/**
 * Send the reminders. `send` is the notification dispatcher, replaceable so the rules can be
 * tested without sending anything.
 */
export async function remindDebtors(
  db: Firestore,
  orgId: string,
  today: string,
  branch: string | null,
  send: (payload: CreateNotificationPayload) => Promise<void> = dispatch
): Promise<RemindResult> {
  const { rows } = await loadBoard(db, orgId, today.slice(0, 7), today, branch)
  const behind = rows.filter((r) => r.debt.overdue > 0)

  const remindedOn = new Map<string, string | null>()
  for (const row of behind) {
    const link = await db.doc(`organizations/${orgId}/children/${row.childId}`).get()
    const on = link.data()?.debtRemindedOn
    remindedOn.set(row.childId, typeof on === 'string' ? on : null)
  }

  const plan = planDebtReminders(rows, remindedOn, today)
  for (const row of plan.send) {
    const message = debtReminderMessage(row)
    await send({
      userId: row.parentId as string,
      orgId,
      role: 'parent',
      type: 'invoice_overdue',
      category: 'billingUpdates',
      title: message.title,
      body: message.body,
      metadata: { orgId, parentId: row.parentId as string, childId: row.childId },
      channel: 'both',
      priority: 'high',
      dedupKey: `debt_reminder_${orgId}_${row.childId}_${today}`,
    })
    await db
      .doc(`organizations/${orgId}/children/${row.childId}`)
      .set({ debtRemindedOn: today }, { merge: true })
  }

  return {
    total: behind.length,
    sent: plan.send.length,
    noParent: plan.noParent.length,
    recently: plan.recently.length,
  }
}
