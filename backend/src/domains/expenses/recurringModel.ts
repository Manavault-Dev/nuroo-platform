/**
 * Regular payments — rent, internet, salaries: what is paid, how much, and when it is next due.
 * Pure (no database): which fields are valid and what the API returns for a stored payment.
 */
import { z } from 'zod'
import { isDay } from '../payments/invoiceReport.js'
import {
  amountSchema,
  daySchema,
  EXPENSE_CURRENCY,
  idSchema,
  optionalText,
  PAYMENT_METHODS,
  type PaymentMethod,
} from './expenseModel.js'
import { daysBetween, recurringStatus, type RecurringStatus } from './recurrence.js'

export const MAX_REMIND_DAYS = 30
export const DEFAULT_REMIND_DAYS = 3

const remindSchema = z.number().int().min(0).max(MAX_REMIND_DAYS)

const sharedFields = {
  /** What to call it ("Аренда офиса"); the category's name is shown when it is empty. */
  title: optionalText(100),
  /** The usual amount: what the payment is expected to be. */
  amount: amountSchema,
  categoryId: idSchema,
  branchId: idSchema.nullish(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  counterparty: optionalText(200),
  comment: optionalText(1000),
  remindDaysBefore: remindSchema,
}

export const createRecurringSchema = z
  .object({
    ...sharedFields,
    /** The day the first payment falls due. It may be in the past: the payment is then overdue. */
    firstDueDate: daySchema,
    remindDaysBefore: remindSchema.optional(),
  })
  .strict()

export const updateRecurringSchema = z
  .object({
    ...sharedFields,
    /** Move the next payment to another day; later months follow its day of the month. */
    nextDueDate: daySchema,
    /** Paused payments are kept, but not reminded of and not paid. */
    active: z.boolean(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'nothing to change' })

/** Mark the payment of one cycle paid. The cycle is named, so a second click cannot pay it twice. */
export const payRecurringSchema = z
  .object({
    dueDate: daySchema,
    amount: amountSchema.optional(),
    /** The day it was actually paid; today when left out. */
    date: daySchema.optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
    comment: optionalText(1000),
  })
  .strict()

export const skipRecurringSchema = z.object({ dueDate: daySchema }).strict()

export interface RecurringDoc {
  id: string
  title: string | null
  amount: number
  currency: string
  categoryId: string
  branchId: string | null
  paymentMethod: PaymentMethod
  counterparty: string | null
  comment: string | null
  dayOfMonth: number
  nextDueDate: string
  remindDaysBefore: number
  active: boolean
  lastPaidFor: string | null
  lastPaidAt: string | null
  status: RecurringStatus
  /** Days until the next payment falls due; negative once it is overdue. */
  daysUntilDue: number
  createdBy: string
}

export function docToRecurring(
  id: string,
  data: Record<string, unknown>,
  today: string
): RecurringDoc {
  const nextDueDate = isDay(data.nextDueDate) ? data.nextDueDate : today
  const lastPaidFor = isDay(data.lastPaidFor) ? data.lastPaidFor : null
  const remindDaysBefore = Number(data.remindDaysBefore ?? DEFAULT_REMIND_DAYS)
  return {
    id,
    title: (data.title as string | null | undefined) ?? null,
    amount: Number(data.amount ?? 0),
    currency: String(data.currency ?? EXPENSE_CURRENCY),
    categoryId: String(data.categoryId ?? ''),
    branchId: (data.branchId as string | null | undefined) ?? null,
    paymentMethod: (data.paymentMethod as PaymentMethod | undefined) ?? 'other',
    counterparty: (data.counterparty as string | null | undefined) ?? null,
    comment: (data.comment as string | null | undefined) ?? null,
    dayOfMonth: Number(data.dayOfMonth ?? Number(nextDueDate.slice(8))),
    nextDueDate,
    remindDaysBefore,
    active: data.active !== false,
    lastPaidFor,
    lastPaidAt: isDay(data.lastPaidAt) ? data.lastPaidAt : null,
    status: recurringStatus({ nextDue: nextDueDate, lastPaidFor, remindDaysBefore, today }),
    daysUntilDue: daysBetween(today, nextDueDate),
    createdBy: String(data.createdBy ?? ''),
  }
}
