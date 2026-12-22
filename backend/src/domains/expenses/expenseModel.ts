/**
 * What an organization spends, and how it sorts that spending.
 *
 * Pure (no database): the rules for what a valid expense or category looks like, and the
 * categories every organization starts with, are unit-tested on their own.
 */
import { z } from 'zod'
import { isDay, todayInOrgTime } from '../payments/invoiceReport.js'

/** Running costs, or money put into things that last (a building, equipment). */
export const CATEGORY_KINDS = ['operating', 'capital'] as const
export type CategoryKind = (typeof CATEGORY_KINDS)[number]

export const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'online', 'other'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const EXPENSE_CURRENCY = 'KGS'

export interface PresetCategory {
  /** Also the document id, so seeding twice can never make two of the same category. */
  key: string
  name: string
  color: string
  kind: CategoryKind
  /**
   * The list's version that added it (1 when it is not said). An organization that was set up
   * before it gets it added once, and only once: one that archived or removed a category
   * of an older version does not get that one back.
   */
  since?: number
}

/** Raise it when a preset is added: organizations set up earlier are topped up to it. */
export const CATEGORY_LIST_VERSION = 2

/** The categories every organization starts with, in the order they are listed. */
export const PRESET_CATEGORIES: readonly PresetCategory[] = [
  { key: 'payroll', name: 'ФОТ (фонд оплаты труда)', color: '#2563EB', kind: 'operating' },
  { key: 'rent', name: 'Аренда', color: '#7C3AED', kind: 'operating' },
  { key: 'cctv', name: 'Видеонаблюдение', color: '#0891B2', kind: 'operating' },
  { key: 'internet', name: 'Интернет', color: '#0EA5E9', kind: 'operating' },
  { key: 'phone', name: 'Телефон', color: '#06B6D4', kind: 'operating' },
  { key: 'taxes', name: 'Налоги', color: '#DC2626', kind: 'operating' },
  { key: 'cleaning', name: 'Хозяйственные и моющие средства', color: '#14B8A6', kind: 'operating' },
  { key: 'waste', name: 'Вывоз мусора', color: '#78716C', kind: 'operating', since: 2 },
  { key: 'food', name: 'Продукты', color: '#16A34A', kind: 'operating' },
  { key: 'stationery', name: 'Канцтовары', color: '#CA8A04', kind: 'operating' },
  { key: 'water', name: 'Вода', color: '#38BDF8', kind: 'operating' },
  { key: 'electricity', name: 'Электричество', color: '#F59E0B', kind: 'operating' },
  { key: 'gas', name: 'Газ', color: '#F97316', kind: 'operating' },
  { key: 'dairy', name: 'Молочная продукция', color: '#84CC16', kind: 'operating' },
  { key: 'marketing', name: 'Маркетинг', color: '#DB2777', kind: 'operating' },
  { key: 'toys', name: 'Игрушки', color: '#E11D48', kind: 'operating' },
  { key: 'capex', name: 'Капитальные вложения', color: '#4F46E5', kind: 'capital' },
  { key: 'other', name: 'Прочее', color: '#64748B', kind: 'operating' },
]

/** A colour for a category someone adds without choosing one. */
export const DEFAULT_CATEGORY_COLOR = '#64748B'

const COLOR_RE = /^#[0-9a-fA-F]{6}$/

const MIN_DAY = '2000-01-01'
/** An expense may be written down a little ahead (an advance), but not years ahead. */
const MAX_DAYS_AHEAD = 366

/** The last day an expense may carry, in the organization's own time. */
export function latestExpenseDay(now: Date = new Date()): string {
  const [y, m, d] = todayInOrgTime(now).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + MAX_DAYS_AHEAD)).toISOString().slice(0, 10)
}

/** Whole tyiyn: an amount may have two decimals, never more. */
export const hasAtMostTwoDecimals = (value: number): boolean =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6

export const roundMoney = (value: number): number => Math.round(value * 100) / 100

export const amountSchema = z
  .number({ message: 'amount must be a number' })
  .finite()
  .positive({ message: 'amount must be greater than zero' })
  .max(1_000_000_000, { message: 'amount is too large' })
  .refine(hasAtMostTwoDecimals, { message: 'amount can have at most two decimals' })

export const daySchema = z
  .string()
  .refine(isDay, { message: 'date must be written as YYYY-MM-DD' })
  .refine((d) => d >= MIN_DAY, { message: 'date is too far in the past' })
  .refine((d) => d <= latestExpenseDay(), { message: 'date is too far in the future' })

export const idSchema = z.string().trim().min(1).max(128)
export const optionalText = (max: number) => z.string().trim().max(max).nullish()

const expenseFields = {
  amount: amountSchema,
  date: daySchema,
  categoryId: idSchema,
  /** null or missing: an expense of the whole organization, not of one branch. */
  branchId: idSchema.nullish(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  /** Who was paid, or who paid us back. */
  counterparty: optionalText(200),
  comment: optionalText(1000),
}

export const createExpenseSchema = z.object(expenseFields).strict()

export const updateExpenseSchema = z
  .object(expenseFields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'nothing to change' })

const nameSchema = z.string().trim().min(1, { message: 'name is required' }).max(60)
const colorSchema = z.string().regex(COLOR_RE, { message: 'color must look like #1A2B3C' })

export const createCategorySchema = z
  .object({
    name: nameSchema,
    color: colorSchema.optional(),
    kind: z.enum(CATEGORY_KINDS).optional(),
  })
  .strict()

export const updateCategorySchema = z
  .object({
    name: nameSchema,
    color: colorSchema,
    kind: z.enum(CATEGORY_KINDS),
    archived: z.boolean(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'nothing to change' })

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>

/** Two names are the same category when they differ only in case or stray spaces. */
export const sameCategoryName = (a: string, b: string): boolean =>
  a.trim().toLocaleLowerCase('ru') === b.trim().toLocaleLowerCase('ru')

// ── stored documents → what the API returns ──────────────────────────────────

type Stamp = Date | { toDate: () => Date } | null | undefined

function toIso(value: Stamp): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : value.toDate()
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export interface ReceiptInfo {
  name: string
  contentType: string
  bytes: number
}

export interface ExpenseDoc {
  id: string
  amount: number
  currency: string
  date: string
  categoryId: string
  branchId: string | null
  paymentMethod: PaymentMethod
  counterparty: string | null
  comment: string | null
  receipt: ReceiptInfo | null
  /** The regular payment this expense was made by marking it paid, if any. */
  recurringId: string | null
  createdBy: string
  createdAt: string | null
  updatedAt: string | null
}

export function docToExpense(id: string, data: Record<string, unknown>): ExpenseDoc {
  const receipt = data.receipt as Partial<ReceiptInfo> | null | undefined
  return {
    id,
    amount: Number(data.amount ?? 0),
    currency: String(data.currency ?? EXPENSE_CURRENCY),
    date: String(data.date ?? ''),
    categoryId: String(data.categoryId ?? ''),
    branchId: (data.branchId as string | null | undefined) ?? null,
    paymentMethod: (data.paymentMethod as PaymentMethod | undefined) ?? 'other',
    counterparty: (data.counterparty as string | null | undefined) ?? null,
    comment: (data.comment as string | null | undefined) ?? null,
    receipt: receipt?.name
      ? {
          name: String(receipt.name),
          contentType: String(receipt.contentType ?? 'application/octet-stream'),
          bytes: Number(receipt.bytes ?? 0),
        }
      : null,
    recurringId: (data.recurringId as string | null | undefined) ?? null,
    createdBy: String(data.createdBy ?? ''),
    createdAt: toIso(data.createdAt as Stamp),
    updatedAt: toIso(data.updatedAt as Stamp),
  }
}

export interface CategoryDoc {
  id: string
  name: string
  color: string
  kind: CategoryKind
  archived: boolean
  /** One of the categories every organization starts with. These can be archived, never deleted. */
  system: boolean
  sortOrder: number
}

export function docToCategory(id: string, data: Record<string, unknown>): CategoryDoc {
  return {
    id,
    name: String(data.name ?? ''),
    color: String(data.color ?? DEFAULT_CATEGORY_COLOR),
    kind: data.kind === 'capital' ? 'capital' : 'operating',
    archived: data.archived === true,
    system: data.system === true,
    sortOrder: Number(data.sortOrder ?? 0),
  }
}
