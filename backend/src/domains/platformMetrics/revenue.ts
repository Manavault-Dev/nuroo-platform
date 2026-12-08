/**
 * Money Nuroo has received, in one ledger: Finik plan payments come in on their own, and
 * the platform admin writes down cash and bank transfers. Each entry says when the money
 * arrived and which months it pays for, so the report can show both what was received in a
 * period and the recurring revenue (MRR) — an annual payment counts a twelfth in each month.
 *
 * Currencies are never converted: every total is per currency.
 */
import {
  addMonths,
  dayOf,
  growthPct,
  inRange,
  isDay,
  isMonth,
  monthOfDay,
  monthsFrom,
  previousRange,
  type DayRange,
} from './days.js'

export const CURRENCIES = ['KGS', 'USD', 'KZT', 'UZS', 'RUB', 'EUR'] as const
export type Currency = (typeof CURRENCIES)[number]
/** How the money arrived. `finik` is only ever set by the Finik import. */
export const METHODS = ['bank_transfer', 'cash', 'card', 'stripe', 'finik', 'other'] as const
export type RevenueMethod = (typeof METHODS)[number]
export const MANUAL_METHODS: readonly RevenueMethod[] = METHODS.filter((m) => m !== 'finik')

export const MAX_MONTHS = 36
const MAX_AMOUNT = 1_000_000_000
const MAX_NOTE = 500
const MAX_NAME = 200

export interface RevenueEntry {
  id: string
  source: 'manual' | 'finik'
  orgId: string | null
  orgName: string
  amount: number
  currency: Currency
  /** The day the money arrived. */
  receivedOn: string
  /** The first month it pays for, `YYYY-MM`. */
  periodStart: string
  /** How many months it pays for. */
  months: number
  method: RevenueMethod
  note: string
  createdAt: string | null
}

/** What the admin types in. The organization is either picked (`orgId`) or named. */
export interface RevenueInput {
  orgId: string | null
  orgName: string
  amount: number
  currency: Currency
  receivedOn: string
  periodStart: string
  months: number
  method: RevenueMethod
  note: string
}

export type ParseResult = { ok: true; value: RevenueInput } | { ok: false; error: string }

const roundMoney = (n: number): number => Math.round(n * 100) / 100
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function parseRevenueInput(body: unknown, today: string): ParseResult {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body must be an object' }
  const b = body as Record<string, unknown>

  const orgId = str(b.orgId) || null
  const orgName = str(b.orgName)
  if (!orgId && !orgName) return { ok: false, error: 'choose an organization or type who paid' }
  if (orgName.length > MAX_NAME) return { ok: false, error: 'the name is too long' }
  if (orgId && !/^[A-Za-z0-9_-]{1,128}$/.test(orgId)) return { ok: false, error: 'bad orgId' }

  const amount = typeof b.amount === 'number' ? b.amount : Number(b.amount)
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return { ok: false, error: 'amount must be a positive number' }
  }
  if (!CURRENCIES.includes(b.currency as Currency)) {
    return { ok: false, error: `currency must be one of ${CURRENCIES.join(', ')}` }
  }
  if (!isDay(b.receivedOn)) return { ok: false, error: 'receivedOn must be a date like 2026-01-31' }
  if (b.receivedOn > today) return { ok: false, error: 'receivedOn cannot be in the future' }

  const periodStart = b.periodStart === undefined ? monthOfDay(b.receivedOn) : b.periodStart
  if (!isMonth(periodStart)) return { ok: false, error: 'periodStart must be a month like 2026-01' }
  const months = b.months === undefined ? 1 : Number(b.months)
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) {
    return { ok: false, error: `months must be a whole number from 1 to ${MAX_MONTHS}` }
  }
  if (!MANUAL_METHODS.includes(b.method as RevenueMethod)) {
    return { ok: false, error: `method must be one of ${MANUAL_METHODS.join(', ')}` }
  }
  const note = str(b.note)
  if (note.length > MAX_NOTE) return { ok: false, error: 'the note is too long' }

  return {
    ok: true,
    value: {
      orgId,
      orgName,
      amount: roundMoney(amount),
      currency: b.currency as Currency,
      receivedOn: b.receivedOn,
      periodStart,
      months,
      method: b.method as RevenueMethod,
      note,
    },
  }
}

/** A completed Finik plan payment as a ledger entry; null for anything not completed. */
export function finikEntry(
  id: string,
  data: Record<string, unknown>,
  orgName: (orgId: string) => string,
  toDate: (v: unknown) => Date | null
): RevenueEntry | null {
  if (data.status !== 'completed') return null
  const amount = Number(data.amount)
  const currency = String(data.currency ?? 'KGS').toUpperCase() as Currency
  const paidAt = toDate(data.completedAt) ?? toDate(data.updatedAt) ?? toDate(data.createdAt)
  if (!Number.isFinite(amount) || amount <= 0 || !paidAt || !CURRENCIES.includes(currency)) {
    return null
  }
  const receivedOn = dayOf(paidAt)
  const orgId = typeof data.orgId === 'string' ? data.orgId : null
  return {
    id: `finik:${id}`,
    source: 'finik',
    orgId,
    orgName: orgId ? orgName(orgId) : '',
    amount: roundMoney(amount),
    currency,
    receivedOn,
    periodStart: monthOfDay(receivedOn),
    months: 1, // plans are sold by the month
    method: 'finik',
    note: typeof data.planId === 'string' ? data.planId : '',
    createdAt: paidAt.toISOString(),
  }
}

export interface CurrencyTotals {
  currency: Currency
  received: number
  previousReceived: number
  growthPct: number | null
  allTime: number
  /** Recurring revenue of the current month. */
  mrr: number
  arr: number
  /** Organizations whose payments cover the current month. */
  payingOrgs: number
  /** Average MRR per paying organization. */
  arpa: number | null
}
export interface MonthRevenue {
  month: string
  currency: Currency
  /** Received on the days of the month that fall in the report's range. */
  received: number
  /** What the month earned: payments spread over the months they cover. */
  recognized: number
}
export interface MethodRevenue {
  method: RevenueMethod
  currency: Currency
  amount: number
  count: number
}
export interface RevenueReport {
  range: DayRange
  previous: DayRange
  currentMonth: string
  totals: CurrencyTotals[]
  byMonth: MonthRevenue[]
  byMethod: MethodRevenue[]
  /** Entries received in the range, newest first. */
  entries: RevenueEntry[]
}

const payerOf = (e: RevenueEntry): string => e.orgId ?? `name:${e.orgName.toLowerCase()}`

function monthsCovered(e: RevenueEntry): string[] {
  return monthsFrom(e.periodStart, addMonths(e.periodStart, e.months - 1))
}

export function computeRevenue(
  entries: RevenueEntry[],
  range: DayRange,
  today: string
): RevenueReport {
  const previous = previousRange(range)
  const currentMonth = monthOfDay(today)
  const reportMonths = monthsFrom(monthOfDay(range.from), monthOfDay(range.to))
  const reportMonthSet = new Set(reportMonths)

  const totals = new Map<Currency, CurrencyTotals & { payers: Set<string> }>()
  const byMonth = new Map<string, MonthRevenue>() // `${month}|${currency}`
  const byMethod = new Map<string, MethodRevenue>()
  const monthRow = (month: string, currency: Currency): MonthRevenue => {
    const key = `${month}|${currency}`
    let row = byMonth.get(key)
    if (!row) byMonth.set(key, (row = { month, currency, received: 0, recognized: 0 }))
    return row
  }

  for (const e of entries) {
    let t = totals.get(e.currency)
    if (!t) {
      totals.set(
        e.currency,
        (t = {
          currency: e.currency,
          received: 0,
          previousReceived: 0,
          growthPct: null,
          allTime: 0,
          mrr: 0,
          arr: 0,
          payingOrgs: 0,
          arpa: null,
          payers: new Set(),
        })
      )
    }
    t.allTime += e.amount
    if (inRange(e.receivedOn, range)) {
      t.received += e.amount
      monthRow(monthOfDay(e.receivedOn), e.currency).received += e.amount
      const key = `${e.method}|${e.currency}`
      const m = byMethod.get(key) ?? { method: e.method, currency: e.currency, amount: 0, count: 0 }
      m.amount += e.amount
      m.count++
      byMethod.set(key, m)
    }
    if (inRange(e.receivedOn, previous)) t.previousReceived += e.amount

    const share = e.amount / e.months
    for (const month of monthsCovered(e)) {
      if (reportMonthSet.has(month)) monthRow(month, e.currency).recognized += share
      if (month === currentMonth) {
        t.mrr += share
        t.payers.add(payerOf(e))
      }
    }
  }

  const totalRows: CurrencyTotals[] = [...totals.values()]
    .map(({ payers, ...t }) => {
      const mrr = roundMoney(t.mrr)
      return {
        ...t,
        received: roundMoney(t.received),
        previousReceived: roundMoney(t.previousReceived),
        growthPct: growthPct(t.received, t.previousReceived),
        allTime: roundMoney(t.allTime),
        mrr,
        arr: roundMoney(mrr * 12),
        payingOrgs: payers.size,
        arpa: payers.size > 0 ? roundMoney(mrr / payers.size) : null,
      }
    })
    .sort((a, b) => b.allTime - a.allTime)

  const currencyOrder = totalRows.map((t) => t.currency)
  return {
    range,
    previous,
    currentMonth,
    totals: totalRows,
    byMonth: [...byMonth.values()]
      .map((r) => ({
        ...r,
        received: roundMoney(r.received),
        recognized: roundMoney(r.recognized),
      }))
      .sort(
        (a, b) =>
          a.month.localeCompare(b.month) ||
          currencyOrder.indexOf(a.currency) - currencyOrder.indexOf(b.currency)
      ),
    byMethod: [...byMethod.values()]
      .map((m) => ({ ...m, amount: roundMoney(m.amount) }))
      .sort((a, b) => b.amount - a.amount),
    entries: entries
      .filter((e) => inRange(e.receivedOn, range))
      .sort(
        (a, b) =>
          b.receivedOn.localeCompare(a.receivedOn) ||
          (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
      ),
  }
}
