export type ExpenseCategoryKind = 'operating' | 'capital'

export const EXPENSE_PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'online', 'other'] as const
export type ExpensePaymentMethod = (typeof EXPENSE_PAYMENT_METHODS)[number]

export interface ExpenseCategory {
  id: string
  name: string
  color: string
  kind: ExpenseCategoryKind
  archived: boolean
  /** One of the categories every organization starts with: it can be archived, never deleted. */
  system: boolean
  sortOrder: number
}

export interface ExpenseCategoryInput {
  name?: string
  color?: string
  kind?: ExpenseCategoryKind
  archived?: boolean
}

export interface ExpenseReceiptInfo {
  name: string
  contentType: string
  bytes: number
}

export interface Expense {
  id: string
  amount: number
  currency: string
  date: string
  categoryId: string
  branchId: string | null
  paymentMethod: ExpensePaymentMethod
  counterparty: string | null
  comment: string | null
  receipt: ExpenseReceiptInfo | null
  createdBy: string
  createdAt: string | null
  updatedAt: string | null
}

export interface ExpenseInput {
  amount: number
  date: string
  categoryId: string
  /** null: an expense of the whole organization. */
  branchId?: string | null
  paymentMethod: ExpensePaymentMethod
  counterparty?: string | null
  comment?: string | null
}

export interface ExpenseListParams {
  from: string
  to: string
  branchId?: string
  categoryId?: string
  paymentMethod?: ExpensePaymentMethod
}

export interface ExpenseList {
  truncated: boolean
  currency: string
  total: number
  expenses: Expense[]
  /** who entered each expense: name by the `createdBy` of the expense */
  authors: Record<string, string>
}

export type RecurringStatus = 'planned' | 'paid' | 'overdue'

export interface RecurringExpense {
  id: string
  title: string | null
  amount: number
  currency: string
  categoryId: string
  branchId: string | null
  paymentMethod: ExpensePaymentMethod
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

export interface RecurringExpenseInput {
  title?: string | null
  amount: number
  categoryId: string
  branchId?: string | null
  paymentMethod: ExpensePaymentMethod
  counterparty?: string | null
  comment?: string | null
  /** The day the first payment falls due; it may already be past. */
  firstDueDate: string
  remindDaysBefore?: number
}

export type RecurringExpensePatch = Partial<Omit<RecurringExpenseInput, 'firstDueDate'>> & {
  nextDueDate?: string
  active?: boolean
}

export interface PayRecurringInput {
  /** The payment being paid: it must still be the next one due. */
  dueDate: string
  amount?: number
  /** The day it was paid; today when left out. */
  date?: string
  paymentMethod?: ExpensePaymentMethod
  comment?: string | null
}

// ── The "Итоги" report ───────────────────────────────────────────────────────

/** How money came in. Finik is recorded by the system; the rest by a person. */
export const INCOME_METHODS = ['cash', 'bank_transfer', 'card', 'finik', 'other'] as const
export type IncomeMethod = (typeof INCOME_METHODS)[number]

export interface IncomeTotals {
  received: number
  /** what was received, by how it was paid */
  byMethod: Record<IncomeMethod, number>
  refunded: number
  /** received less refunded: what the organization kept */
  net: number
}

export interface ExpenseTotals {
  total: number
  operating: number
  capital: number
  count: number
}

export interface PeriodTotals {
  from: string
  to: string
  income: IncomeTotals
  expenses: ExpenseTotals
  /** ПиУ: income kept, less running costs; capital spending is shown apart. */
  operatingProfit: number
  /** ДДС: all money in less all money out, capital spending included. */
  netCashFlow: number
}

export interface SummaryMonth {
  /** YYYY-MM */
  month: string
  income: number
  operating: number
  capital: number
  operatingProfit: number
  netCashFlow: number
}

export interface SummaryCategory {
  categoryId: string
  name: string
  color: string
  kind: ExpenseCategoryKind
  amount: number
  /** percent of all expenses of the period */
  share: number
  count: number
}

export interface SummaryChange {
  amount: number
  /** null when the earlier period had nothing to compare with */
  percent: number | null
}

export interface FinanceSummary {
  current: PeriodTotals
  previous: PeriodTotals
  change: {
    income: SummaryChange
    expenses: SummaryChange
    operatingProfit: SummaryChange
    netCashFlow: SummaryChange
  }
  byMonth: SummaryMonth[]
  byCategory: SummaryCategory[]
}

export interface FinanceSummaryParams {
  from: string
  to: string
  branchId?: string
}

export interface ExpenseExportParams extends FinanceSummaryParams {
  format: 'csv' | 'xlsx'
  categoryId?: string
  lang?: 'ru' | 'en'
}
