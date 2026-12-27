/**
 * The months of a child's plan, for ticking off the ones that were paid before the center
 * used the system (what its spreadsheet recorded).
 *
 * Pure, so what counts as paid, owed or not charged is unit-tested.
 */

export interface PastInvoice {
  status: string
  amount: number
  paidAmount?: number
  periodStart?: string
  sourceType?: string
}

export type PastMonthState = 'paid' | 'owed' | 'none'

export interface PastMonthRow {
  /** YYYY-MM */
  month: string
  state: PastMonthState
  /** what the month asks; 0 when there is no charge for it */
  amount: number
  /** what is still to pay of it */
  left: number
}

const nextMonth = (month: string): string => {
  const [y, m] = month.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** The months from the plan's first one up to this month, oldest first, with where each stands. */
export function pastMonthRows(input: {
  from: string
  today: string
  invoices: PastInvoice[]
}): PastMonthRow[] {
  const current = input.today.slice(0, 7)
  const byMonth = new Map<string, PastInvoice>()
  for (const invoice of input.invoices) {
    if (invoice.sourceType !== 'monthly_tuition' || !invoice.periodStart) continue
    if (['canceled', 'expired', 'failed'].includes(invoice.status)) continue
    byMonth.set(invoice.periodStart.slice(0, 7), invoice)
  }

  const rows: PastMonthRow[] = []
  // ten years at most: a start that old is a typo, as on the server
  for (let m = input.from, n = 0; m <= current && n < 120; m = nextMonth(m), n += 1) {
    const invoice = byMonth.get(m)
    if (!invoice) {
      rows.push({ month: m, state: 'none', amount: 0, left: 0 })
      continue
    }
    const paid = invoice.status === 'paid' ? invoice.amount : (invoice.paidAmount ?? 0)
    const left = Math.max(0, Math.round((invoice.amount - paid) * 100) / 100)
    rows.push({
      month: m,
      state: left > 0 ? 'owed' : 'paid',
      amount: invoice.amount,
      left,
    })
  }
  return rows
}

/** The month a date falls in, when it is a real day (YYYY-MM-DD…): the admission month. */
export function monthOfDay(day: string | null | undefined): string | null {
  return day && /^\d{4}-(0[1-9]|1[0-2])/.test(day) ? day.slice(0, 7) : null
}

/** The months a plan can start in: from the earliest wanted up to this month, newest first. */
export function planStartOptions(input: {
  today: string
  admission?: string | null
  current?: string | null
}): string[] {
  const current = input.today.slice(0, 7)
  const [y, m] = current.split('-').map(Number)
  const twoYearsBack = new Date(Date.UTC(y, m - 1 - 24, 1)).toISOString().slice(0, 7)
  const candidates = [twoYearsBack, monthOfDay(input.admission), input.current].filter(
    (v): v is string => !!v && v <= current
  )
  const earliest = candidates.reduce((a, b) => (a < b ? a : b))
  const months: string[] = []
  for (
    let cursor = earliest, n = 0;
    cursor <= current && n < 120;
    cursor = nextMonth(cursor), n += 1
  )
    months.push(cursor)
  return months.reverse()
}

/** What a new plan starts from by default: the admission month, never later than this month. */
export function defaultPlanStart(input: {
  today: string
  admission?: string | null
  current?: string | null
}): string {
  const current = input.today.slice(0, 7)
  if (input.current) return input.current
  const admission = monthOfDay(input.admission)
  if (admission && admission <= current) return admission
  return current
}

// ── months written in by hand ────────────────────────────────────────────────

/** Every month from `from` to `to`, both included, oldest first (ten years at most). */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = []
  for (let m = from, n = 0; m <= to && n < 120; m = nextMonth(m), n += 1) months.push(m)
  return months
}

const previousMonth = (month: string): string => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7)
}

/**
 * The months a person may write in: the last full month back to three years ago, or further back
 * for a child admitted earlier. The month still going is not one of them (it is paid the usual way).
 */
export function writeInMonths(input: {
  today: string
  admission?: string | null
  planFrom?: string | null
}): string[] {
  const last = previousMonth(input.today.slice(0, 7))
  const [y, m] = last.split('-').map(Number)
  const threeYearsBack = new Date(Date.UTC(y, m - 1 - 35, 1)).toISOString().slice(0, 7)
  const wanted = [threeYearsBack, monthOfDay(input.admission), input.planFrom].filter(
    (v): v is string => !!v && v <= last
  )
  const earliest = wanted.reduce((a, b) => (a < b ? a : b))
  return monthsBetween(earliest, last).reverse()
}

export interface PastListRow {
  /** YYYY-MM */
  month: string
  /** none: nothing was charged for it (it can be written in); owed: a charge waits; paid: done */
  state: 'none' | 'owed' | 'paid'
  /** what is still to pay of an existing charge */
  left: number
}

const MONTHS_FIRST_SCREEN = 12

/**
 * Every past month a person may mark as paid, oldest first, like the rows of a spreadsheet: back to
 * the month the child was admitted, or a year back when that is not known (`earlier` adds more
 * years). The month still going is not listed: it is paid the usual way.
 */
export function pastMonthList(input: {
  today: string
  admission?: string | null
  planFrom?: string | null
  invoices: PastInvoice[]
  /** extra years shown when the admission month is not known */
  earlier?: number
}): PastListRow[] {
  const last = previousMonth(input.today.slice(0, 7))
  const [y, m] = last.split('-').map(Number)
  const admission = monthOfDay(input.admission)
  const back = admission
    ? null
    : new Date(Date.UTC(y, m - 1 - (MONTHS_FIRST_SCREEN - 1 + 12 * (input.earlier ?? 0)), 1))
        .toISOString()
        .slice(0, 7)
  const wanted = [admission ?? back, input.planFrom].filter((v): v is string => !!v && v <= last)
  if (wanted.length === 0) return []
  const earliest = wanted.reduce((a, b) => (a < b ? a : b))

  const byMonth = new Map<string, PastInvoice>()
  for (const invoice of input.invoices) {
    if (invoice.sourceType !== 'monthly_tuition' || !invoice.periodStart) continue
    if (['canceled', 'expired', 'failed'].includes(invoice.status)) continue
    byMonth.set(invoice.periodStart.slice(0, 7), invoice)
  }
  return monthsBetween(earliest, last).map((month) => {
    const invoice = byMonth.get(month)
    if (!invoice) return { month, state: 'none' as const, left: 0 }
    const paid = invoice.status === 'paid' ? invoice.amount : (invoice.paidAmount ?? 0)
    const left = Math.max(0, Math.round((invoice.amount - paid) * 100) / 100)
    return { month, state: left > 0 ? ('owed' as const) : ('paid' as const), left }
  })
}
