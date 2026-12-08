/**
 * The money report an accountant needs: what came in, what is expected, what is overdue,
 * and a file of every invoice to take into their own books.
 *
 * Pure (no database): the rules for which invoice counts where, and how a CSV file must be
 * written so Excel and 1C open it correctly, are unit-tested.
 *
 * Meaning of the three numbers, for a period:
 *   received — money that arrived in the period (by the date it was paid);
 *   expected — unpaid invoices that fall due in the period and are not yet late;
 *   overdue  — unpaid invoices that fell due in the period and are already late.
 *   refunded — money given back in the period (by the date of the refund). What the
 *              organization kept is received minus refunded.
 * Only invoices that can still bring money count as expected or overdue: canceled, failed
 * and expired ones do not.
 */
import type { InvoiceDoc } from './invoice.service.js'
import { paidAmountOf } from './invoicePayments.js'
import type { InvoiceSourceType } from './invoiceSource.js'
import { refundedTotal } from './invoiceRefunds.js'
import type { IncomeEvent, RefundEvent } from './incomeLedger.js'

/** Dates are days in the organization's own time (Bishkek, no daylight saving). */
export const REPORT_TZ = 'Asia/Bishkek'
const TZ_OFFSET = '+06:00'
export const MAX_PERIOD_DAYS = 366

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** Today's date as YYYY-MM-DD in the organization's time. */
export function todayInOrgTime(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: REPORT_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export type PeriodResult =
  | { ok: true; from: string; to: string }
  | { ok: false; reason: 'invalid_date' | 'reversed' | 'too_long' }

export function parsePeriod(from: unknown, to: unknown): PeriodResult {
  if (!isDay(from) || !isDay(to)) return { ok: false, reason: 'invalid_date' }
  if (from > to) return { ok: false, reason: 'reversed' }
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1
  if (days > MAX_PERIOD_DAYS) return { ok: false, reason: 'too_long' }
  return { ok: true, from, to }
}

/** The first and last instant of a period, for comparing with payment times. */
export function periodBounds(from: string, to: string): { start: Date; end: Date } {
  return {
    start: new Date(`${from}T00:00:00.000${TZ_OFFSET}`),
    end: new Date(`${to}T23:59:59.999${TZ_OFFSET}`),
  }
}

// ── What each invoice is, for the report ─────────────────────────────────────

export type ReportStatus = 'paid' | 'expected' | 'overdue' | 'closed'

/**
 * Where an invoice stands today. An invoice still "pending" whose date has passed is
 * already overdue, even if the nightly check has not marked it yet.
 */
export function reportStatus(
  invoice: Pick<InvoiceDoc, 'status' | 'dueDate'>,
  today: string
): ReportStatus {
  switch (invoice.status) {
    case 'paid':
      return 'paid'
    case 'overdue':
      return 'overdue'
    case 'pending':
    case 'upcoming':
      return invoice.dueDate && invoice.dueDate < today ? 'overdue' : 'expected'
    default:
      return 'closed' // canceled, failed, expired
  }
}

export interface Bucket {
  count: number
  amount: number
}

export interface InvoiceSummary {
  from: string
  to: string
  received: Bucket
  expected: Bucket
  overdue: Bucket
  refunded: Bucket
  /** the same numbers for each source of invoices */
  bySource: Partial<
    Record<
      InvoiceSourceType,
      { received: Bucket; expected: Bucket; overdue: Bucket; refunded: Bucket }
    >
  >
}

const empty = (): Bucket => ({ count: 0, amount: 0 })
const add = (bucket: Bucket, amount: number) => {
  bucket.count += 1
  bucket.amount = Math.round((bucket.amount + amount) * 100) / 100
}

/**
 * `income`, when given, is where "received" and "refunded" come from: every payment by the day
 * it came in (cash and transfers too), and each refund by the day it was given back. Without it
 * they are worked out from the invoices alone, as before the payments ledger existed. What is
 * "expected" or "overdue" is what is still owed on an invoice, so a part payment lowers it.
 */
export function summarizeInvoices(
  invoices: InvoiceDoc[],
  input: { from: string; to: string; today: string },
  income?: { received: IncomeEvent[]; refunds: RefundEvent[] }
): InvoiceSummary {
  const { from, to, today } = input
  const { start, end } = periodBounds(from, to)
  const summary: InvoiceSummary = {
    from,
    to,
    received: empty(),
    expected: empty(),
    overdue: empty(),
    refunded: empty(),
    bySource: {},
  }
  const sourceBuckets = (source: InvoiceSourceType) =>
    (summary.bySource[source] ??= {
      received: empty(),
      expected: empty(),
      overdue: empty(),
      refunded: empty(),
    })

  if (income) {
    const sourceOf = new Map(invoices.map((i) => [i.id, i.sourceType]))
    const tally = (
      events: Array<{ invoiceId: string; amount: number }>,
      key: 'received' | 'refunded'
    ) => {
      // "invoices: N" counts invoices, not payments: one invoice paid in two parts is one
      const seen = new Map<string, Set<string>>()
      for (const e of events) {
        const source = sourceOf.get(e.invoiceId) ?? 'monthly_tuition'
        for (const [bucket, id] of [
          [summary[key], 'all'],
          [sourceBuckets(source)[key], source],
        ] as const) {
          const ids = seen.get(id) ?? new Set<string>()
          seen.set(id, ids)
          bucket.amount = Math.round((bucket.amount + e.amount) * 100) / 100
          if (!ids.has(e.invoiceId)) {
            ids.add(e.invoiceId)
            bucket.count += 1
          }
        }
      }
    }
    tally(income.received, 'received')
    tally(income.refunds, 'refunded')
  }

  for (const invoice of invoices) {
    if (!income) {
      for (const refund of invoice.refunds ?? []) {
        const at = refund.at.getTime()
        if (at >= start.getTime() && at <= end.getTime()) {
          add(summary.refunded, refund.amount)
          add(sourceBuckets(invoice.sourceType).refunded, refund.amount)
        }
      }
    }
    const kind = reportStatus(invoice, today)
    const dueInPeriod = !!invoice.dueDate && invoice.dueDate >= from && invoice.dueDate <= to

    if (kind === 'paid') {
      const paidAt = invoice.paidAt?.getTime()
      if (!income && paidAt !== undefined && paidAt >= start.getTime() && paidAt <= end.getTime()) {
        add(summary.received, invoice.amount)
        add(sourceBuckets(invoice.sourceType).received, invoice.amount)
      }
    } else if ((kind === 'expected' || kind === 'overdue') && dueInPeriod) {
      // what is still owed: a part already paid is not expected again
      const owed = Math.max(0, invoice.amount - Math.min(paidAmountOf(invoice), invoice.amount))
      add(summary[kind], owed)
      add(sourceBuckets(invoice.sourceType)[kind], owed)
    }
  }
  return summary
}

// ── The file ─────────────────────────────────────────────────────────────────

export type ExportLang = 'ru' | 'en'
export const isExportLang = (value: unknown): value is ExportLang =>
  value === 'ru' || value === 'en'

const COLUMNS: Record<ExportLang, string[]> = {
  ru: [
    'Номер счёта',
    'Дата выставления',
    'Срок оплаты',
    'Дата оплаты',
    'Ребёнок',
    'Родитель',
    'Описание',
    'Источник',
    'Сумма',
    'Валюта',
    'Статус',
    'Филиал',
    'Платёж в платёжной системе',
    'Период с',
    'Период по',
    'Возвращено',
    'Дата возврата',
  ],
  en: [
    'Invoice number',
    'Issued',
    'Due date',
    'Paid on',
    'Child',
    'Parent',
    'Description',
    'Source',
    'Amount',
    'Currency',
    'Status',
    'Branch',
    'Provider payment',
    'Period from',
    'Period to',
    'Refunded',
    'Refund date',
  ],
}

const STATUS_LABELS: Record<ExportLang, Record<string, string>> = {
  ru: {
    paid: 'оплачен',
    pending: 'к оплате',
    upcoming: 'ожидается',
    overdue: 'просрочен',
    canceled: 'отменён',
    failed: 'ошибка оплаты',
    expired: 'истёк',
  },
  en: {
    paid: 'paid',
    pending: 'due',
    upcoming: 'upcoming',
    overdue: 'overdue',
    canceled: 'canceled',
    failed: 'payment failed',
    expired: 'expired',
  },
}

const SOURCE_LABELS: Record<ExportLang, Record<InvoiceSourceType, string>> = {
  ru: {
    monthly_tuition: 'Ежемесячная оплата',
    booking: 'Запись',
    course: 'Курс',
    event_ticket: 'Мероприятие',
    manual: 'Выставлен вручную',
  },
  en: {
    monthly_tuition: 'Monthly payment',
    booking: 'Booking',
    course: 'Course',
    event_ticket: 'Event',
    manual: 'Created by hand',
  },
}

export interface ExportRow {
  invoice: InvoiceDoc
  childName: string
  parentName: string
  branchName: string
}

/** 2026-12-05 → 05.12.2026 (the way accountants read dates here); empty stays empty. */
export function formatDay(day: string | undefined | null): string {
  return day && isDay(day) ? `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}` : ''
}

function dayOf(date: Date | undefined): string {
  return date ? formatDay(todayInOrgTime(date)) : ''
}

export function formatAmount(amount: number, lang: ExportLang): string {
  const fixed = amount.toFixed(2)
  return lang === 'ru' ? fixed.replace('.', ',') : fixed
}

/**
 * One cell, safe for a spreadsheet. Text that starts with = + - @ (or a tab/return) is read
 * by Excel as a formula: a child named "=HYPERLINK(...)" must not run when the file is opened.
 * Quotes, the delimiter and line breaks are escaped the standard way.
 */
export function csvCell(value: string, delimiter = ';'): string {
  let text = value
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /["\r\n]/.test(text) || text.includes(delimiter) ? `"${text.replace(/"/g, '""')}"` : text
}

const BOM = '﻿' // tells Excel the file is UTF-8, or Cyrillic turns into garbage
const DELIMITER = ';' // what Russian-language Excel expects in a .csv
const EOL = '\r\n'

export function buildInvoicesCsv(rows: ExportRow[], lang: ExportLang): string {
  const line = (cells: string[]) => cells.map((c) => csvCell(c, DELIMITER)).join(DELIMITER)
  const body = rows.map(({ invoice, childName, parentName, branchName }) =>
    line([
      invoice.invoiceId,
      dayOf(invoice.createdAt),
      formatDay(invoice.dueDate),
      dayOf(invoice.paidAt),
      childName,
      parentName,
      invoice.description ?? '',
      SOURCE_LABELS[lang][invoice.sourceType],
      // the amount is a number for the spreadsheet: never prefixed like text
      formatAmount(invoice.amount, lang),
      invoice.currency,
      STATUS_LABELS[lang][invoice.status] ?? invoice.status,
      branchName,
      invoice.providerPaymentId ?? '',
      formatDay(invoice.periodStart),
      formatDay(invoice.periodEnd),
      // what was given back, and when the last refund was recorded
      refundedTotal(invoice) > 0 ? formatAmount(refundedTotal(invoice), lang) : '',
      dayOf(invoice.refunds?.at(-1)?.at),
    ])
  )
  return BOM + [line(COLUMNS[lang]), ...body].join(EOL) + EOL
}
