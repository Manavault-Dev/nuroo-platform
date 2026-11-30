/**
 * When a parent is reminded to pay, and what the reminder says.
 *
 * One schedule for every invoice, counted from the due date:
 *   3 days before, 1 day before, on the day, then 1, 3, 7 and 14 days after.
 * Seven messages at most, spread out, each sent once. After that a person takes over:
 * a parent who ignores two weeks of reminders needs a call, not an eighth push.
 *
 * Pure (no database, no clock of its own), so the rules that matter are unit-tested:
 * which stage is current, that a stage is never repeated, that a job that missed a few
 * days sends ONE catch-up message and not all the missed ones, and that long-forgotten
 * invoices are left alone.
 */
import type { InvoiceDoc } from './invoice.service.js'

export type ReminderStageId =
  | 'before_3'
  | 'before_1'
  | 'due_today'
  | 'overdue_1'
  | 'overdue_3'
  | 'overdue_7'
  | 'overdue_14'

export interface ReminderStage {
  id: ReminderStageId
  /** days from the due date: negative before it, positive after */
  offset: number
  /** the message type the app already knows how to open */
  kind: 'invoice_due' | 'invoice_overdue'
}

/** In time order. The position in this list is what "later stage" means. */
export const REMINDER_STAGES: readonly ReminderStage[] = [
  { id: 'before_3', offset: -3, kind: 'invoice_due' },
  { id: 'before_1', offset: -1, kind: 'invoice_due' },
  { id: 'due_today', offset: 0, kind: 'invoice_due' },
  { id: 'overdue_1', offset: 1, kind: 'invoice_overdue' },
  { id: 'overdue_3', offset: 3, kind: 'invoice_overdue' },
  { id: 'overdue_7', offset: 7, kind: 'invoice_overdue' },
  { id: 'overdue_14', offset: 14, kind: 'invoice_overdue' },
]

/**
 * How long after its day a stage can still be sent when the daily job was down. Past this
 * the moment has gone: an old invoice must not suddenly get a message about an old date.
 */
export const CATCH_UP_DAYS = 7

const DAY_MS = 86_400_000

const dayNumber = (day: string): number => Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS)

export const stageIndex = (id: string | null | undefined): number =>
  REMINDER_STAGES.findIndex((s) => s.id === id)

/**
 * The reminder to send today for this invoice, or null. Only invoices a parent can still
 * pay (due or overdue, with a payment link) are reminded; the stage must be later than the
 * last one already sent.
 */
export function nextReminder(
  invoice: Pick<InvoiceDoc, 'status' | 'dueDate' | 'paymentUrl'> & {
    lastReminderStage?: string | null
  },
  today: string
): ReminderStage | null {
  if (invoice.status !== 'pending' && invoice.status !== 'overdue') return null
  if (!invoice.paymentUrl || !invoice.dueDate) return null

  // Days since the due date: negative while it is still ahead.
  const sinceDue = dayNumber(today) - dayNumber(invoice.dueDate)
  if (Number.isNaN(sinceDue)) return null

  // The latest stage whose day has come…
  let current = -1
  REMINDER_STAGES.forEach((stage, i) => {
    if (stage.offset <= sinceDue) current = i
  })
  if (current === -1) return null

  // …unless that day is too long ago (and nothing newer is coming).
  const stage = REMINDER_STAGES[current]
  const isLast = current === REMINDER_STAGES.length - 1
  if (isLast && sinceDue - stage.offset > CATCH_UP_DAYS) return null

  return current > stageIndex(invoice.lastReminderStage) ? stage : null
}

// ── The words ────────────────────────────────────────────────────────────────

export interface ReminderMessage {
  type: ReminderStage['kind']
  title: string
  body: string
  priority: 'normal' | 'high'
}

const money = (amount: number, currency: string) =>
  `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(amount)} ${currency}`

const day = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`

/** Short and clear, what is owed and by when; the payment link is one tap away in the app. */
export function reminderMessage(
  stage: ReminderStage,
  invoice: Pick<InvoiceDoc, 'amount' | 'currency' | 'dueDate' | 'description'>
): ReminderMessage {
  const message = baseMessage(stage, invoice)
  // A parent with two children gets two invoices: say which one this is.
  const what = invoice.description?.trim()
  return what && what.length <= 80 ? { ...message, body: `${what}. ${message.body}` } : message
}

function baseMessage(
  stage: ReminderStage,
  invoice: Pick<InvoiceDoc, 'amount' | 'currency' | 'dueDate'>
): ReminderMessage {
  const sum = money(invoice.amount, invoice.currency)
  const due = day(invoice.dueDate)
  switch (stage.id) {
    case 'before_3':
      return {
        type: stage.kind,
        title: 'Скоро срок оплаты',
        body: `Через 3 дня, ${due}, нужно оплатить ${sum}. Нажмите, чтобы оплатить.`,
        priority: 'normal',
      }
    case 'before_1':
      return {
        type: stage.kind,
        title: 'Завтра срок оплаты',
        body: `Завтра, ${due}, срок оплаты ${sum}. Нажмите, чтобы оплатить.`,
        priority: 'normal',
      }
    case 'due_today':
      return {
        type: stage.kind,
        title: 'Сегодня срок оплаты',
        body: `Сегодня нужно оплатить ${sum}. Нажмите, чтобы оплатить.`,
        priority: 'high',
      }
    case 'overdue_1':
      return {
        type: stage.kind,
        title: 'Оплата просрочена',
        body: `Срок оплаты ${sum} был ${due}. Оплатите, пожалуйста, как только сможете.`,
        priority: 'high',
      }
    case 'overdue_3':
    case 'overdue_7':
      return {
        type: stage.kind,
        title: 'Напоминание об оплате',
        body: `Счёт на ${sum} от ${due} всё ещё не оплачен. Нажмите, чтобы оплатить.`,
        priority: 'high',
      }
    case 'overdue_14':
      return {
        type: stage.kind,
        title: 'Последнее напоминание об оплате',
        body: `Счёт на ${sum} от ${due} не оплачен уже 2 недели. Если есть вопросы, свяжитесь с центром.`,
        priority: 'high',
      }
  }
}
