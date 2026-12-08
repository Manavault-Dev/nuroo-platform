'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Pause, Pencil, Play, Plus, Repeat, SkipForward, Trash2 } from 'lucide-react'
import { useAlert } from '@/components/ui/AlertDialog'
import { buttonClass } from '@/components/ui/Button'
import {
  apiClient,
  type Branch,
  type ExpenseCategory,
  type RecurringExpense,
  type RecurringStatus,
} from '@/lib/b2b/api'
import { formatDay, formatMoney } from '@/lib/b2b/expenseForm'
import { PayRecurringModal } from './PayRecurringModal'
import { RecurringModal } from './RecurringModal'

interface Props {
  orgId: string
  categories: ExpenseCategory[]
  categoryById: Map<string, ExpenseCategory>
  branches: Branch[]
  branchFilter: string
  /** An expense was recorded (a payment was paid): the list of expenses is out of date. */
  onExpensesChanged: () => void
}

const CHIP: Record<RecurringStatus, string> = {
  planned: 'bg-sky-50 text-sky-700',
  paid: 'bg-emerald-50 text-emerald-700',
  overdue: 'bg-rose-50 text-rose-700',
}

/** Planned, and close enough that the reminder is on. */
const isDueSoon = (p: RecurringExpense) =>
  p.active && p.status === 'planned' && p.daysUntilDue <= p.remindDaysBefore

export function RecurringSection({
  orgId,
  categories,
  categoryById,
  branches,
  branchFilter,
  onExpensesChanged,
}: Props) {
  const t = useTranslations('b2b.pages.finance.expenses.recurring')
  const te = useTranslations('b2b.pages.finance.expenses')
  const locale = useLocale()
  const { confirm, alert } = useAlert()
  const [payments, setPayments] = useState<RecurringExpense[]>([])
  const [loaded, setLoaded] = useState(false)
  const [editing, setEditing] = useState<RecurringExpense | 'new' | null>(null)
  const [paying, setPaying] = useState<RecurringExpense | null>(null)

  const load = useCallback(async () => {
    try {
      setPayments(await apiClient.getRecurringExpenses(orgId))
    } catch {
      // the block simply stays as it was; the expenses below report their own failures
    } finally {
      setLoaded(true)
    }
  }, [orgId])

  useEffect(() => {
    void load()
  }, [load])

  const shown = branchFilter ? payments.filter((p) => p.branchId === branchFilter) : payments
  const attention = shown.filter((p) => p.active && (p.status === 'overdue' || isDueSoon(p)))

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action()
      await load()
    } catch {
      alert(t('failed'), { type: 'error' })
    }
  }

  const skip = async (p: RecurringExpense) => {
    const ok = await confirm(t('skipConfirm.message', { date: formatDay(p.nextDueDate, locale) }), {
      title: t('skipConfirm.title'),
      confirmLabel: t('skipConfirm.button'),
      cancelLabel: te('form.cancel'),
    })
    if (ok) await run(() => apiClient.skipRecurringExpense(orgId, p.id, p.nextDueDate))
  }

  const remove = async (p: RecurringExpense) => {
    const name = p.title || categoryById.get(p.categoryId)?.name || ''
    const ok = await confirm(t('deleteConfirm.message', { name }), {
      title: t('deleteConfirm.title'),
      confirmLabel: t('deleteConfirm.button'),
      cancelLabel: te('form.cancel'),
    })
    if (ok) await run(() => apiClient.deleteRecurringExpense(orgId, p.id))
  }

  const detail = (p: RecurringExpense): string => {
    if (!p.active) return t('paused')
    const date = formatDay(p.nextDueDate, locale)
    if (p.status === 'overdue') return `${date} · ${t('overdueBy', { days: -p.daysUntilDue })}`
    if (p.status === 'paid' && p.lastPaidAt) {
      return `${t('lastPaid', { date: formatDay(p.lastPaidAt, locale) })} · ${t('form.nextDue')}: ${date}`
    }
    return `${date} · ${p.daysUntilDue === 0 ? t('dueToday') : t('dueIn', { days: p.daysUntilDue })}`
  }

  const iconButton =
    'rounded-xl p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50'

  return (
    <section aria-labelledby="recurring-title" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="recurring-title" className="text-base font-bold text-gray-900">
            {t('title')}
            {attention.length > 0 && (
              <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 align-middle text-xs font-semibold text-amber-800">
                {t('attention', { count: attention.length })}
              </span>
            )}
          </h2>
          <p className="text-sm text-gray-500">{t('subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className={`${buttonClass('secondary')} max-sm:w-full max-sm:justify-center`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('add')}
        </button>
      </div>

      {loaded && shown.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-gray-200 px-4 py-4 text-sm text-gray-500">
          <Repeat className="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
          <div>
            <p className="font-semibold text-gray-700">{t('emptyTitle')}</p>
            <p>{t('emptyHint')}</p>
          </div>
        </div>
      ) : (
        <ul className="space-y-2">
          {shown.map((p) => {
            const category = categoryById.get(p.categoryId)
            const soon = isDueSoon(p)
            return (
              <li
                key={p.id}
                className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border bg-white px-4 py-3 shadow-sm ${
                  p.active && p.status === 'overdue'
                    ? 'border-rose-200'
                    : soon
                      ? 'border-amber-200'
                      : 'border-gray-100'
                } ${p.active ? '' : 'opacity-60'}`}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: category?.color ?? '#94A3B8' }}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 basis-48">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-gray-900">
                    <span className="truncate">{p.title || category?.name || '—'}</span>
                    {p.active && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          soon ? 'bg-amber-50 text-amber-800' : CHIP[p.status]
                        }`}
                      >
                        {t(`status.${p.status}`)}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-gray-500">{detail(p)}</p>
                </div>
                <p className="text-base font-bold tabular-nums text-gray-900">
                  {formatMoney(p.amount, locale, p.currency)}
                </p>
                <div className="flex flex-wrap items-center gap-1">
                  {p.active && (
                    <button
                      type="button"
                      onClick={() => setPaying(p)}
                      className={buttonClass(p.status === 'paid' ? 'soft' : 'primary')}
                    >
                      {t('pay')}
                    </button>
                  )}
                  {p.active && (
                    <button
                      type="button"
                      onClick={() => void skip(p)}
                      aria-label={t('skip')}
                      title={t('skip')}
                      className={iconButton}
                    >
                      <SkipForward className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void run(() =>
                        apiClient.updateRecurringExpense(orgId, p.id, { active: !p.active })
                      )
                    }
                    aria-label={p.active ? t('pause') : t('resume')}
                    title={p.active ? t('pause') : t('resume')}
                    className={iconButton}
                  >
                    {p.active ? (
                      <Pause className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Play className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(p)}
                    aria-label={t('edit')}
                    title={t('edit')}
                    className={iconButton}
                  >
                    <Pencil className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(p)}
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

      {editing && (
        <RecurringModal
          key={editing === 'new' ? 'new' : editing.id}
          orgId={orgId}
          payment={editing === 'new' ? null : editing}
          categories={categories}
          branches={branches}
          defaultBranchId={branchFilter}
          onClose={() => setEditing(null)}
          onSaved={() => void load()}
        />
      )}
      {paying && (
        <PayRecurringModal
          key={`${paying.id}-${paying.nextDueDate}`}
          orgId={orgId}
          payment={paying}
          onClose={() => setPaying(null)}
          onDone={() => {
            void load()
            onExpensesChanged()
          }}
        />
      )}
    </section>
  )
}
