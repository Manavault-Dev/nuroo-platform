import type { ApiCoreCtor } from '../core'
import { ApiError } from '../core'
import type {
  Expense,
  ExpenseCategory,
  ExpenseCategoryInput,
  ExpenseExportParams,
  ExpenseInput,
  ExpenseList,
  ExpenseListParams,
  FinanceSummary,
  FinanceSummaryParams,
  PayRecurringInput,
  RecurringExpense,
  RecurringExpenseInput,
  RecurringExpensePatch,
} from '../types/expenses'

export function withExpensesApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class ExpensesApi extends Base {
    async getExpenseCategories(orgId: string): Promise<ExpenseCategory[]> {
      const res = await this.request<{ ok: boolean; categories: ExpenseCategory[] }>(
        `/orgs/${orgId}/expense-categories`
      )
      return res.categories
    }

    async createExpenseCategory(
      orgId: string,
      input: ExpenseCategoryInput & { name: string }
    ): Promise<ExpenseCategory> {
      const res = await this.request<{ ok: boolean; category: ExpenseCategory }>(
        `/orgs/${orgId}/expense-categories`,
        { method: 'POST', body: JSON.stringify(input) }
      )
      return res.category
    }

    async updateExpenseCategory(
      orgId: string,
      categoryId: string,
      patch: ExpenseCategoryInput
    ): Promise<ExpenseCategory> {
      const res = await this.request<{ ok: boolean; category: ExpenseCategory }>(
        `/orgs/${orgId}/expense-categories/${categoryId}`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      )
      return res.category
    }

    async deleteExpenseCategory(orgId: string, categoryId: string): Promise<void> {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/expense-categories/${categoryId}`, {
        method: 'DELETE',
      })
    }

    async getExpenses(orgId: string, params: ExpenseListParams): Promise<ExpenseList> {
      const qs = new URLSearchParams({ from: params.from, to: params.to })
      if (params.branchId) qs.set('branchId', params.branchId)
      if (params.categoryId) qs.set('categoryId', params.categoryId)
      if (params.paymentMethod) qs.set('paymentMethod', params.paymentMethod)
      const res = await this.request<ExpenseList & { ok: boolean }>(`/orgs/${orgId}/expenses?${qs}`)
      return {
        truncated: res.truncated,
        currency: res.currency,
        total: res.total,
        expenses: res.expenses,
        authors: res.authors ?? {},
      }
    }

    async createExpense(orgId: string, input: ExpenseInput): Promise<Expense> {
      const res = await this.request<{ ok: boolean; expense: Expense }>(`/orgs/${orgId}/expenses`, {
        method: 'POST',
        body: JSON.stringify(input),
      })
      return res.expense
    }

    async updateExpense(
      orgId: string,
      expenseId: string,
      patch: Partial<ExpenseInput>
    ): Promise<Expense> {
      const res = await this.request<{ ok: boolean; expense: Expense }>(
        `/orgs/${orgId}/expenses/${expenseId}`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      )
      return res.expense
    }

    async deleteExpense(orgId: string, expenseId: string): Promise<void> {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/expenses/${expenseId}`, {
        method: 'DELETE',
      })
    }

    /** Attach (or replace) the receipt: a photo or a PDF, up to 10 MB. */
    async uploadExpenseReceipt(orgId: string, expenseId: string, file: File): Promise<Expense> {
      const formData = new FormData()
      formData.append('file', file)

      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/expenses/${expenseId}/receipt`, {
        method: 'POST',
        body: formData,
        headers,
        cache: 'no-store',
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new ApiError(error.error || 'Upload failed', response.status, error.code)
      }
      return (await response.json()).expense as Expense
    }

    /** The receipt file, to open in a new tab. It needs the login token, so it is not a plain link. */
    async downloadExpenseReceipt(
      orgId: string,
      expenseId: string,
      retryAuth = true
    ): Promise<{ blob: Blob; filename: string }> {
      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/expenses/${expenseId}/receipt`, {
        cache: 'no-store',
        headers,
      })

      if (response.status === 401 && retryAuth && this.tokenProvider) {
        const previous = this.token
        const refreshed = await this.resolveToken(true)
        if (refreshed && refreshed !== previous) {
          return this.downloadExpenseReceipt(orgId, expenseId, false)
        }
      }
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new ApiError(error.error || 'Download failed', response.status, error.code)
      }
      const header = response.headers.get('Content-Disposition') ?? ''
      const encoded = /filename\*=UTF-8''([^;]+)/.exec(header)?.[1]
      const plain = /filename="([^"]+)"/.exec(header)?.[1]
      return {
        blob: await response.blob(),
        filename: encoded ? decodeURIComponent(encoded) : (plain ?? 'receipt'),
      }
    }

    async getRecurringExpenses(orgId: string): Promise<RecurringExpense[]> {
      const res = await this.request<{ ok: boolean; payments: RecurringExpense[] }>(
        `/orgs/${orgId}/recurring-expenses`
      )
      return res.payments
    }

    async createRecurringExpense(
      orgId: string,
      input: RecurringExpenseInput
    ): Promise<RecurringExpense> {
      const res = await this.request<{ ok: boolean; payment: RecurringExpense }>(
        `/orgs/${orgId}/recurring-expenses`,
        { method: 'POST', body: JSON.stringify(input) }
      )
      return res.payment
    }

    async updateRecurringExpense(
      orgId: string,
      recurringId: string,
      patch: RecurringExpensePatch
    ): Promise<RecurringExpense> {
      const res = await this.request<{ ok: boolean; payment: RecurringExpense }>(
        `/orgs/${orgId}/recurring-expenses/${recurringId}`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      )
      return res.payment
    }

    async deleteRecurringExpense(orgId: string, recurringId: string): Promise<void> {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/recurring-expenses/${recurringId}`, {
        method: 'DELETE',
      })
    }

    /** The payment was made: records an expense and moves the next date on a month. */
    async payRecurringExpense(
      orgId: string,
      recurringId: string,
      input: PayRecurringInput
    ): Promise<RecurringExpense> {
      const res = await this.request<{ ok: boolean; payment: RecurringExpense }>(
        `/orgs/${orgId}/recurring-expenses/${recurringId}/pay`,
        { method: 'POST', body: JSON.stringify(input) }
      )
      return res.payment
    }

    /** This month is not paid and not owed: move the next date on without an expense. */
    async skipRecurringExpense(
      orgId: string,
      recurringId: string,
      dueDate: string
    ): Promise<RecurringExpense> {
      const res = await this.request<{ ok: boolean; payment: RecurringExpense }>(
        `/orgs/${orgId}/recurring-expenses/${recurringId}/skip`,
        { method: 'POST', body: JSON.stringify({ dueDate }) }
      )
      return res.payment
    }

    /** Income, expenses, ПиУ and ДДС for a period, with the period before it for comparison. */
    async getFinanceSummary(orgId: string, params: FinanceSummaryParams): Promise<FinanceSummary> {
      const qs = new URLSearchParams({ from: params.from, to: params.to })
      if (params.branchId) qs.set('branchId', params.branchId)
      const res = await this.request<{ ok: boolean; summary: FinanceSummary }>(
        `/orgs/${orgId}/finance/summary?${qs}`
      )
      return res.summary
    }

    /** The expenses of a period as a spreadsheet file, ready to be saved. */
    async downloadExpensesExport(
      orgId: string,
      params: ExpenseExportParams,
      retryAuth = true
    ): Promise<{ blob: Blob; filename: string }> {
      if (!this.token) await this.resolveToken(false)
      const qs = new URLSearchParams({ from: params.from, to: params.to, format: params.format })
      if (params.branchId) qs.set('branchId', params.branchId)
      if (params.categoryId) qs.set('categoryId', params.categoryId)
      if (params.lang) qs.set('lang', params.lang)

      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/expenses/export?${qs}`, {
        cache: 'no-store',
        headers,
      })

      if (response.status === 401 && retryAuth && this.tokenProvider) {
        const previous = this.token
        const refreshed = await this.resolveToken(true)
        if (refreshed && refreshed !== previous) {
          return this.downloadExpensesExport(orgId, params, false)
        }
      }
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new ApiError(error.error || 'Export failed', response.status, error.code)
      }
      const named = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')
      return {
        blob: await response.blob(),
        filename: named?.[1] ?? `nuroo-expenses_${params.from}_${params.to}.${params.format}`,
      }
    }

    /** The journal of payments and refunds of a period as a spreadsheet file, ready to be saved. */
    async downloadPaymentsJournal(
      orgId: string,
      params: { from: string; to: string; branchId?: string; lang?: 'ru' | 'en' },
      retryAuth = true
    ): Promise<{ blob: Blob; filename: string }> {
      if (!this.token) await this.resolveToken(false)
      const qs = new URLSearchParams({ from: params.from, to: params.to })
      if (params.branchId) qs.set('branchId', params.branchId)
      if (params.lang) qs.set('lang', params.lang)

      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/payments/export?${qs}`, {
        cache: 'no-store',
        headers,
      })

      if (response.status === 401 && retryAuth && this.tokenProvider) {
        const previous = this.token
        const refreshed = await this.resolveToken(true)
        if (refreshed && refreshed !== previous) {
          return this.downloadPaymentsJournal(orgId, params, false)
        }
      }
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new ApiError(error.error || 'Export failed', response.status, error.code)
      }
      const named = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')
      return {
        blob: await response.blob(),
        filename: named?.[1] ?? `nuroo-payments_${params.from}_${params.to}.csv`,
      }
    }

    async deleteExpenseReceipt(orgId: string, expenseId: string): Promise<void> {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/expenses/${expenseId}/receipt`, {
        method: 'DELETE',
      })
    }
  }
}
