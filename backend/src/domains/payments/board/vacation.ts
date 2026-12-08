/**
 * A child's time away (holiday, illness or a frozen subscription): a stretch of days (or no end yet, for a frozen subscription) when the
 * child is away and is not expected. It is kept on the child as `vacation`. A month the vacation
 * covers from first day to last is not charged; the days of it show as "vacation" in attendance
 * instead of "absent". Pure (no database).
 */
import { z } from 'zod'
import { isDay } from '../invoiceReport.js'
import { monthRange } from './feePlan.js'

export const VACATION_REASONS = ['vacation', 'sick', 'freeze'] as const
/** why the child is away: only a label, the money rules are the same for all */
export type VacationReason = (typeof VACATION_REASONS)[number]

export interface Vacation {
  /** first day away, YYYY-MM-DD */
  from: string
  /** last day away; null while it has no end yet */
  to: string | null
  reason: VacationReason
  note: string | null
}

const day = z
  .string()
  .refine(isDay, { message: 'dates must be written as YYYY-MM-DD' })
  .refine((d) => d >= '2000-01-01', { message: 'date is too far in the past' })

export const vacationSchema = z
  .object({
    from: day,
    to: day.nullable(),
    reason: z.enum(VACATION_REASONS).default('vacation'),
    note: z.string().trim().max(300).nullish(),
  })
  .strict()
  .refine((v) => v.to === null || v.to >= v.from, {
    message: 'the last day cannot be before the first',
    path: ['to'],
  })
  // an illness ends: with no end date it would stop the charges until someone remembered
  .refine((v) => v.reason !== 'sick' || v.to !== null, {
    message: 'an illness needs a last day',
    path: ['to'],
  })

export function docToVacation(data: Record<string, unknown> | undefined): Vacation | null {
  const v = data?.vacation as Record<string, unknown> | null | undefined
  if (!v || !isDay(v.from)) return null
  return {
    from: v.from,
    to: isDay(v.to) ? v.to : null,
    reason: (VACATION_REASONS as readonly unknown[]).includes(v.reason)
      ? (v.reason as VacationReason)
      : 'vacation',
    note: typeof v.note === 'string' && v.note ? v.note : null,
  }
}

/** Is the child away on this day? */
export function onVacation(vacation: Vacation | null | undefined, dayStr: string): boolean {
  return !!vacation && vacation.from <= dayStr && (vacation.to === null || dayStr <= vacation.to)
}

/** Does the vacation cover the whole month, so that month is not charged? */
export function coversMonth(vacation: Vacation | null | undefined, month: string): boolean {
  if (!vacation) return false
  const { first, last } = monthRange(month)
  return vacation.from <= first && (vacation.to === null || vacation.to >= last)
}

/** Does the vacation touch any day of the month? */
export function touchesMonth(vacation: Vacation | null | undefined, month: string): boolean {
  if (!vacation) return false
  const { first, last } = monthRange(month)
  return vacation.from <= last && (vacation.to === null || vacation.to >= first)
}
