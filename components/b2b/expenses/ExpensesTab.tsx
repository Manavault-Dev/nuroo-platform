'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertCircle, Paperclip, Pencil, Plus, Receipt, Tags, Trash2 } from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { buttonClass } from '@/components/ui/Button'
import { NativeSelect } from '@/components/ui/Field'
import { EmptyState } from '@/components/ui/soft'
import { apiClient, type Branch, type Expense } from '@/lib/b2b/api'
import { formatDay, formatMoney } from '@/lib/b2b/expenseForm'
import type { PeriodPreset } from '@/lib/b2b/reportPeriod'
import { CategoriesModal } from './CategoriesModal'
import { ExpenseModal } from './ExpenseModal'
import { openExpenseReceipt } from './openExpenseReceipt'
import { RecurringSection } from './RecurringSection'
import { EXPENSE_PERIODS, useExpenses } from './useExpenses'

interface Props {
  orgId: string
  branches: Branch[]
  branchFilter: string
  onBranchChange: (branchId: string) => void
}

export function ExpensesTab({ orgId, branches, branchFilter, onBranchChange }: Props) {
  const t = useTranslations('b2b.pages.finance.expenses')
  const locale = useLocale()
  const { confirm, alert } = useAlert()
  const x = useExpenses(orgId, branchFilter)
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [managingCategories, setManagingCategories] = useState(false)

  const expenses = x.data?.expenses ?? []
  const money = (value: number) => formatMoney(value, locale, x.data?.currency)

  const remove = async (expense: Expense) => {
    const ok = await confirm(t('deleteConfirm', { amount: money(expense.amount) }), {
      title: t('deleteTitle'),
      confirmLabel: t('deleteConfirmButton'),
      cancelLabel: t('form.cancel'),
    })
    if (!ok) return
    try {
      await apiClient.deleteExpense(orgId, expense.id)
      await x.reload()
    } catch {
      alert(t('deleteFailed'), { type: 'error' })
    }
  }

  const showReceipt = async (expense: Expense) => {
    try {
      await openExpenseReceipt(orgId, expense.id)
    } catch {
      alert(t('form.receiptOpenFailed'), { type: 'error' })
    }
  }

  return (
    <div className="space-y-5">
      <RecurringSection
        orgId={orgId}
        categories={x.categories}
        categoryById={x.categoryById}
        branches={branches}
        branchFilter={branchFilter}
        onExpensesChanged={() => void x.reload()}
      />

      {/* choose what to look at, and add */}
      <div className="flex flex-wrap items-center gap-3">
        <NativeSelect
          value={x.period}
          onChange={(e) => x.setPeriod(e.target.value as PeriodPreset)}
          aria-label={t('total')}
          className="!w-auto !py-2.5"
        >
          {EXPENSE_PERIODS.map((p) => (
            <option key={p} value={p}>
              {t(`period.${p}`)}
            </option>
          ))}
        </NativeSelect>
        {branches.length > 1 && (
          <NativeSelect
            value={branchFilter}
            onChange={(e) => onBranchChange(e.target.value)}
            aria-label={t('branch')}
            className="!w-auto !py-2.5"
          >
            <option value="">{t('allBranches')}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NativeSelect>
        )}
        <NativeSelect
          value={x.categoryId}
          onChange={(e) => x.setCategoryId(e.target.value)}
          aria-label={t('form.category')}
          className="!w-auto !py-2.5"
        >
          <option value="">{t('allCategories')}</option>
          {x.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.archived ? `${c.name} · ${t('categoriesModal.archived')}` : c.name}
            </option>
          ))}
        </NativeSelect>
        <div className="ml-auto flex gap-2 max-sm:w-full">
          <button
            type="button"
            onClick={() => setManagingCategories(true)}
            className={`${buttonClass('secondary')} max-sm:flex-auto max-sm:justify-center whitespace-nowrap`}
          >
            <Tags className="h-4 w-4" aria-hidden="true" />
            {t('categories')}
          </button>
          <button
            type="button"
            onClick={() => setEditing('new')}
            className={`${buttonClass('primary')} max-sm:flex-auto max-sm:justify-center whitespace-nowrap`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('add')}
          </button>
        </div>
      </div>

      {x.loading && !x.data ? (
        <PageSpinner />
      ) : x.failed ? (
        <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{t('loadFailed')}</span>
          <button type="button" onClick={() => void x.reload()} className="font-semibold underline">
            {t('retry')}
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-4 rounded-3xl border border-gray-100 bg-white px-6 py-5 shadow-sm">
            <div>
              <p className="text-xs font-medium text-gray-500">{t('total')}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 sm:text-3xl">
                {money(x.data?.total ?? 0)}
              </p>
            </div>
            <p className="text-sm text-gray-500">{t('count', { count: expenses.length })}</p>
          </div>

          {x.data?.truncated && (
            <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {t('truncated')}
            </p>
          )}

          {expenses.length === 0 ? (
            <EmptyState
              icon={Receipt}
              tone="amber"
              title={t('empty')}
              hint={t('emptyHint')}
              action={
                <button
                  type="button"
                  onClick={() => setEditing('new')}
                  className={buttonClass('primary')}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t('add')}
                </button>
              }
            />
          ) : (
            <ul className="space-y-2">
              {expenses.map((expense) => {
                const category = x.categoryById.get(expense.categoryId)
                const details = [expense.counterparty, expense.comment].filter(Boolean).join(' · ')
                const author = x.data?.authors?.[expense.createdBy]
                return (
                  <li
                    key={expense.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-gray-100 bg-white px-4 py-3 shadow-sm"
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: category?.color ?? '#94A3B8' }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {category?.name ?? '—'}
                      </p>
                      <p className="truncate text-xs text-gray-500">
                        {formatDay(expense.date, locale)} · {t(`methods.${expense.paymentMethod}`)}
                        {details && ` · ${details}`}
                        {author && ` · ${t('addedBy', { name: author })}`}
                      </p>
                    </div>
                    <p className="text-base font-bold tabular-nums text-gray-900">
                      {money(expense.amount)}
                    </p>
                    <div className="flex items-center">
                      {expense.receipt && (
                        <button
                          type="button"
                          onClick={() => void showReceipt(expense)}
                          aria-label={t('hasReceipt')}
                          title={t('hasReceipt')}
                          className="rounded-xl p-2 text-primary-600 hover:bg-primary-50"
                        >
                          <Paperclip className="h-5 w-5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing(expense)}
                        aria-label={t('edit')}
                        title={t('edit')}
                        className="rounded-xl p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                      >
                        <Pencil className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(expense)}
                        aria-label={t('delete')}
                        title={t('delete')}
                        className="rounded-xl p-2 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {editing && (
        <ExpenseModal
          key={editing === 'new' ? 'new' : editing.id}
          orgId={orgId}
          expense={editing === 'new' ? null : editing}
          categories={x.categories}
          branches={branches}
          defaultBranchId={branchFilter}
          onClose={() => setEditing(null)}
          onSaved={() => void x.reload()}
        />
      )}
      {managingCategories && (
        <CategoriesModal
          orgId={orgId}
          categories={x.categories}
          onClose={() => setManagingCategories(false)}
          onChanged={() => {
            void x.loadCategories()
            void x.reload()
          }}
        />
      )}
    </div>
  )
}
