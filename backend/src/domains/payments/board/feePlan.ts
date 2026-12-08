/**
 * What each child pays each month, and the charges that follow from it.
 *
 * A child's plan is two numbers kept on the child — how much a month, and on which day it is due.
 * From it the system makes one charge per month (an invoice nobody has to create): from the month
 * the plan began up to this month, never further back and never ahead. Pure (no database).
 */
import { z } from 'zod'
import { dueInMonth } from '../../expenses/recurrence.js'

export interface FeePlan {
  amount: number
  /** the day of the month it is due, 1-31 (a short month takes its last day) */
  dueDay: number
  /** the first month it is charged, YYYY-MM */
  from: string
}

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

export const amountField = z
  .number({ message: 'amount must be a number' })
  .finite()
  .positive({ message: 'amount must be greater than zero' })
  .max(1_000_000_000)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, {
    message: 'amount can have at most two decimals',
  })

/** What a person sets: the usual amount and the day. The month it starts is this one, unless chosen. */
export const setPlanSchema = z
  .object({
    amount: amountField,
    dueDay: z.number().int().min(1).max(31),
    from: z.string().regex(MONTH_RE, { message: 'from must look like 2026-12' }).optional(),
  })
  .strict()

/** Change what one month asks: 0 means this month is not charged. */
export const adjustMonthSchema = z
  .object({
    amount: z
      .number({ message: 'amount must be a number' })
      .finite()
      .min(0)
      .max(1_000_000_000)
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, {
        message: 'amount can have at most two decimals',
      }),
    note: z.string().trim().max(500).nullish(),
  })
  .strict()

export function docToPlan(data: Record<string, unknown> | undefined): FeePlan | null {
  const fee = data?.fee as Record<string, unknown> | null | undefined
  if (!fee || typeof fee.amount !== 'number' || fee.amount <= 0) return null
  const dueDay = Number(fee.dueDay)
  const from = String(fee.from ?? '')
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 || !MONTH_RE.test(from)) return null
  return { amount: fee.amount, dueDay, from }
}

/** The months a plan charges, oldest first: from its start up to and including `current`. */
export function chargeMonths(plan: FeePlan, current: string): string[] {
  const months: string[] = []
  let [y, m] = plan.from.split('-').map(Number)
  const [cy, cm] = current.split('-').map(Number)
  while (y < cy || (y === cy && m <= cm)) {
    months.push(`${y}-${String(m).padStart(2, '0')}`)
    if (m === 12) {
      y += 1
      m = 1
    } else m += 1
    if (months.length > 120) break // ten years: a plan that old is a typo, not a debt
  }
  return months
}

/** The id of a month's charge: fixed, so making it twice makes it once. */
export const chargeId = (childId: string, month: string) => `fee_${childId}_${month}`

/** The day a month's charge falls due. */
export function chargeDueDate(month: string, dueDay: number): string {
  const [y, m] = month.split('-').map(Number)
  return dueInMonth(y, m, dueDay)
}

export function monthRange(month: string): { first: string; last: string } {
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { first: `${month}-01`, last: `${month}-${String(lastDay).padStart(2, '0')}` }
}
