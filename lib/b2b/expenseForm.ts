/**
 * The small rules of the expense form, kept apart from the screen so they can be tested:
 * reading an amount the way people type it, and which files may be attached as a receipt.
 */
export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024
export const RECEIPT_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'
const RECEIPT_TYPES = RECEIPT_ACCEPT.split(',')

/**
 * "12 500,50" and "12500.5" both mean what they say. Returns null for anything that is not
 * an amount the server accepts: above zero, at most two decimals, not absurdly large.
 */
export function parseAmountInput(raw: string): number | null {
  const cleaned = raw.replace(/[\s  ]/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const value = Number(cleaned)
  return value > 0 && value <= 1_000_000_000 ? value : null
}

export type ReceiptProblem = 'too_large' | 'wrong_type'

/** Why a chosen file cannot be a receipt, or null when it can. */
export function receiptProblem(file: { size: number; type: string }): ReceiptProblem | null {
  if (!RECEIPT_TYPES.includes(file.type)) return 'wrong_type'
  if (file.size > MAX_RECEIPT_BYTES) return 'too_large'
  return null
}

export function formatMoney(value: number, locale: string, currency = 'KGS'): string {
  // whole amounts without decimals, others always with two: 12 500 and 12 500,50, never 12 500,5
  const decimals = Number.isInteger(value) ? 0 : 2
  const text = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value + 0) // + 0: a negative zero would be written "-0"
  return `${text} ${currency}`
}

/** A stored amount back into the text box, without a trailing ".0". */
export const amountToInput = (value: number): string => String(value)

/** Today as YYYY-MM-DD on the person's own calendar. */
export function todayDay(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** "5 нояб.": the year is added only when it is not the current one. */
export function formatDay(day: string, locale: string, now: Date = new Date()): string {
  const date = new Date(`${day}T00:00:00`)
  if (Number.isNaN(date.getTime())) return day
  return date.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}
