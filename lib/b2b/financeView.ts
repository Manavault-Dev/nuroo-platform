/**
 * The small rules of how the "Итоги" screen draws numbers, kept apart from the screen so they
 * can be tested: whether a change is good news, how tall a bar is, and where a chart's top edge is.
 */
export type ChangeTone = 'good' | 'bad' | 'flat'

/**
 * Is a change good or bad? More income is good, more spending is not: `higherIsBetter` says
 * which way the number should go.
 */
export function changeTone(amount: number, higherIsBetter: boolean): ChangeTone {
  if (amount === 0) return 'flat'
  return amount > 0 === higherIsBetter ? 'good' : 'bad'
}

/** The top of a chart's scale: the next round number (1, 2, 5, 10, 20, 50 …) above the biggest value. */
export function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  for (const step of [1, 2, 5, 10]) {
    if (value <= step * magnitude) return step * magnitude
  }
  return 10 * magnitude
}

/** A bar's height as a percent of the chart. Money below zero draws no bar (the figure still says it). */
export function barPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0
  return Math.min(100, (value / max) * 100)
}

/** "дек. 26": the month a "YYYY-MM" names, in the reader's language. */
export function monthLabel(month: string, locale: string): string {
  const [y, m] = month.split('-').map(Number)
  const date = new Date(y, (m || 1) - 1, 1)
  if (Number.isNaN(date.getTime())) return month
  return date.toLocaleDateString(locale, { month: 'short', year: '2-digit' })
}

/** "+25 %" / "−16,7 %": a percent with its sign, for a number that moved. */
export function formatPercent(percent: number, locale: string): string {
  return `${new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format(percent)}%`
}
