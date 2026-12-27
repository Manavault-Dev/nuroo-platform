'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  AlertCircle,
  Archive,
  Banknote,
  BellRing,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  History,
  Pencil,
  Plane,
  Settings,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { buttonClass } from '@/components/ui/Button'
import { NativeSelect } from '@/components/ui/Field'
import { EmptyState } from '@/components/ui/soft'
import { apiClient, type Branch, type BoardRow, type BoardState } from '@/lib/b2b/api'
import { formatMoney } from '@/lib/b2b/expenseForm'
import { countBoard, monthName, shiftMonth, type BoardFilter } from '@/lib/b2b/paymentBoard'
import { AcceptPaymentModal } from './AcceptPaymentModal'
import { AdjustMonthModal } from './AdjustMonthModal'
import { ChildHistoryModal } from './ChildHistoryModal'
import { FeePlanModal } from './FeePlanModal'
import { PaymentSettingsModal } from './PaymentSettingsModal'
import { usePaymentBoard } from './usePaymentBoard'

interface Props {
  orgId: string
  branches: Branch[]
  branchFilter: string
  onBranchChange: (branchId: string) => void
}

const TOTAL =
  'flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-3 sm:block sm:rounded-3xl sm:border sm:border-gray-100 sm:bg-white sm:p-5 sm:shadow-sm'
const AMOUNT = 'text-lg font-bold tabular-nums sm:mt-1 sm:text-2xl'

const PILL: Record<BoardState, string> = {
  paid: 'bg-emerald-100 text-emerald-700',
  partial: 'bg-amber-100 text-amber-700',
  overdue: 'bg-rose-100 text-rose-700',
  pending: 'bg-sky-100 text-sky-700',
  none: 'bg-gray-100 text-gray-500',
}
const DOT: Record<BoardState, string> = {
  paid: 'bg-emerald-500',
  partial: 'bg-amber-500',
  overdue: 'bg-rose-500',
  pending: 'bg-sky-400',
  none: 'bg-gray-300',
}

const FILTERS: Array<[BoardFilter, 'all' | 'owe' | 'paid' | 'none']> = [
  ['all', 'all'],
  ['owe', 'owe'],
  ['paid', 'paid'],
  ['none', 'none'],
]

type Dialog =
  | { kind: 'accept'; row: BoardRow }
  | { kind: 'fee'; row: BoardRow }
  | { kind: 'adjust'; row: BoardRow }
  | { kind: 'history'; row: BoardRow }
  | { kind: 'bulkFee' }
  | { kind: 'settings' }
  | null

/**
 * The one screen for who has paid: a month, the children with what they should pay, what they
 * paid and what is left, and a button to take a payment. No invoices to create or send.
 */
export function PaymentBoard({ orgId, branches, branchFilter, onBranchChange }: Props) {
  const t = useTranslations('b2b.pages.finance.board')
  const locale = useLocale()
  const b = usePaymentBoard(orgId, branchFilter)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [reminding, setReminding] = useState(false)
  const { confirm, alert } = useAlert()
  const money = (v: number) => formatMoney(v, locale)
  const counts = b.board ? countBoard(b.board.rows) : null
  const canGoNext = !!b.currentMonth && b.month < b.currentMonth
  // children nobody has said an amount for yet
  const withoutPlan = b.board?.rows.filter((r) => !r.plan).length ?? 0
  // families who are late and can be reached: those with a parent in the app
  const remindable = b.board?.rows.filter((r) => r.debt.overdue > 0 && r.parentId).length ?? 0

  const remindAll = async () => {
    const ok = await confirm(t('remind.confirm', { count: remindable }), {
      title: t('remind.confirmTitle'),
      confirmLabel: t('remind.button'),
    })
    if (!ok) return
    setReminding(true)
    try {
      const r = await apiClient.remindDebtors(orgId)
      const parts = [
        r.sent > 0 ? t('remind.sent', { count: r.sent }) : '',
        r.recently > 0 ? t('remind.recently', { count: r.recently }) : '',
        r.noParent > 0 ? t('remind.noParent', { count: r.noParent }) : '',
      ].filter(Boolean)
      alert(parts.length > 0 ? parts.join(' ') : t('remind.none'), {
        type: r.sent > 0 ? 'success' : 'info',
      })
    } catch {
      alert(t('remind.failed'), { type: 'error' })
    } finally {
      setReminding(false)
    }
  }

  return (
    <section className="space-y-5">
      {/* the month, the branch, and the reminder */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-gray-100">
          <button
            type="button"
            onClick={() => b.setMonth(shiftMonth(b.month, -1))}
            disabled={!b.month}
            aria-label={t('prevMonth')}
            className="rounded-xl p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-40"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="inline-block min-w-[10rem] text-center text-sm font-bold text-gray-900 first-letter:uppercase">
            {b.month ? monthName(b.month, locale) : '…'}
          </span>
          <button
            type="button"
            onClick={() => b.setMonth(shiftMonth(b.month, 1))}
            disabled={!canGoNext}
            aria-label={t('nextMonth')}
            className="rounded-xl p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {branches.length > 1 && (
          <NativeSelect
            value={branchFilter}
            onChange={(e) => onBranchChange(e.target.value)}
            className="!w-auto !py-2.5"
            aria-label="branch"
          >
            <option value="">—</option>
            {branches.map((br) => (
              <option key={br.id} value={br.id}>
                {br.name}
              </option>
            ))}
          </NativeSelect>
        )}
        <div className="ml-auto flex items-center gap-2">
          {remindable > 0 && (
            <button
              type="button"
              onClick={() => void remindAll()}
              disabled={reminding}
              className={`${buttonClass('secondary')} whitespace-nowrap`}
            >
              <BellRing className="h-4 w-4" aria-hidden="true" />
              {t('remind.button')}
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-rose-700">
                {remindable}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDialog({ kind: 'settings' })}
            aria-label={t('settings.open')}
            title={t('settings.open')}
            className="rounded-xl p-2.5 text-gray-500 ring-1 ring-gray-200 hover:bg-gray-50"
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {b.loading && !b.board ? (
        <PageSpinner />
      ) : b.failed ? (
        <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{t('loadFailed')}</span>
          <button type="button" onClick={() => void b.reload()} className="font-semibold underline">
            {t('retry')}
          </button>
        </div>
      ) : b.board && counts ? (
        <div className={b.loading ? 'space-y-5 opacity-60 transition-opacity' : 'space-y-5'}>
          {/* three numbers: one compact card on a phone, three cards on a wider screen */}
          <dl className="grid grid-cols-1 divide-y divide-gray-100 rounded-3xl border border-gray-100 bg-white shadow-sm sm:grid-cols-3 sm:gap-4 sm:divide-y-0 sm:border-0 sm:bg-transparent sm:shadow-none">
            <div className={TOTAL}>
              <dt className="text-sm font-medium text-gray-500 sm:text-xs">{t('expected')}</dt>
              <dd className={`${AMOUNT} text-gray-900`}>{money(b.board.totals.expected)}</dd>
            </div>
            <div className={TOTAL}>
              <dt className="text-sm font-medium text-gray-500 sm:text-xs">{t('received')}</dt>
              <dd className={`${AMOUNT} text-emerald-700`}>{money(b.board.totals.received)}</dd>
            </div>
            <div className={TOTAL}>
              <dt className="text-sm font-medium text-gray-500 sm:text-xs">{t('debt')}</dt>
              <dd
                className={`${AMOUNT} ${b.board.totals.debt > 0 ? 'text-rose-700' : 'text-gray-900'}`}
              >
                {money(b.board.totals.debt)}
              </dd>
              {b.board.totals.overdue > 0 && (
                <dd className="basis-full text-right text-xs text-rose-600 sm:mt-1 sm:text-left">
                  {t('ofWhichLate', { amount: money(b.board.totals.overdue) })}
                </dd>
              )}
            </div>
          </dl>

          {withoutPlan > 0 && b.board.rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-violet-100 bg-violet-50 px-4 py-3">
              <CalendarClock className="h-5 w-5 shrink-0 text-violet-600" aria-hidden="true" />
              <p className="min-w-0 flex-1 basis-56 text-sm text-violet-900">
                {t('noPlanBanner', { count: withoutPlan })}
              </p>
              <button
                type="button"
                onClick={() => setDialog({ kind: 'bulkFee' })}
                className={`${buttonClass('primary')} whitespace-nowrap`}
              >
                {t('noPlanAction')}
              </button>
            </div>
          )}

          {b.board.rows.length === 0 ? (
            <EmptyState icon={Users} tone="sky" title={t('emptyTitle')} hint={t('emptyHint')} />
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {FILTERS.map(([value, key]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={b.filter === value}
                    onClick={() => b.setFilter(value)}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                      b.filter === value
                        ? 'bg-gray-900 text-white'
                        : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {t(`filter.${key}`)}{' '}
                    <span className="tabular-nums opacity-70">{counts[value]}</span>
                  </button>
                ))}
              </div>

              <div className="hidden items-center gap-3 px-4 text-xs font-medium uppercase tracking-wide text-gray-400 2xl:flex">
                <span className="min-w-0 flex-1">{t('columns.child')}</span>
                <span className="w-24 shrink-0 text-right">{t('columns.due')}</span>
                <span className="w-24 shrink-0 text-right">{t('columns.paid')}</span>
                <span className="w-24 shrink-0 text-right">{t('columns.left')}</span>
                <span className="w-32 shrink-0 text-center" />
                <span className="w-72 shrink-0" />
              </div>

              {b.shown.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500">
                  {t('emptyFilter')}
                </p>
              ) : (
                <ul className="space-y-2">
                  {b.shown.map((row) => {
                    const owes = row.debt.total > 0
                    const olderDebt = row.debt.total > row.month.remaining + 0.001
                    return (
                      <li
                        key={row.childId}
                        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-gray-100 bg-white px-4 py-3 shadow-sm"
                      >
                        {/* on a phone: name and state on top, then the debt, then the buttons */}
                        <div className="min-w-0 flex-1 basis-0 md:basis-44">
                          <p className="break-words text-[15px] font-semibold text-gray-900 md:truncate">
                            {row.name}
                          </p>
                          <p className="text-xs text-gray-400 md:truncate">
                            {row.plan
                              ? t('planLine', {
                                  amount: money(row.plan.amount),
                                  day: row.plan.dueDay,
                                })
                              : row.archived
                                ? t('archivedLine')
                                : t('noPlan')}
                          </p>
                          {row.vacation && (
                            <p className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                              <Plane className="h-3 w-3" aria-hidden="true" />
                              {row.vacation.to
                                ? t('awayUntil', {
                                    reason: t(`awayReason.${row.vacation.reason}`),
                                    date: new Date(
                                      `${row.vacation.to}T12:00:00`
                                    ).toLocaleDateString(locale, {
                                      day: 'numeric',
                                      month: 'short',
                                    }),
                                  })
                                : t(`awayReason.${row.vacation.reason}`)}
                            </p>
                          )}
                          {row.archived && (
                            <p
                              className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                              title={t('archivedHint')}
                            >
                              <Archive className="h-3 w-3" aria-hidden="true" />
                              {t('archived')}
                            </p>
                          )}
                        </div>
                        <p className="w-24 shrink-0 text-right text-sm tabular-nums text-gray-700 max-2xl:hidden">
                          {row.month.charged > 0 ? money(row.month.charged) : '—'}
                        </p>
                        <p className="w-24 shrink-0 text-right text-sm tabular-nums text-emerald-700 max-2xl:hidden">
                          {row.month.paid > 0 ? money(row.month.paid) : '—'}
                        </p>
                        <div
                          className={`w-24 shrink-0 text-right max-md:order-3 max-md:flex max-md:w-full max-md:items-baseline max-md:gap-2 max-md:text-left ${owes ? '' : 'max-md:hidden'}`}
                        >
                          <span className="text-sm text-gray-500 md:hidden">{t('debt')}</span>
                          <p
                            className={`text-sm font-semibold tabular-nums ${owes ? 'text-rose-700' : 'text-gray-300'}`}
                          >
                            {owes ? money(row.debt.total) : '—'}
                          </p>
                          {olderDebt && (
                            <p className="text-[11px] leading-tight text-gray-400">
                              {t('debtOlder')}
                            </p>
                          )}
                        </div>
                        <div className="flex w-32 shrink-0 justify-center self-start max-md:order-2 max-md:w-auto md:self-auto">
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${PILL[row.state]}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${DOT[row.state]}`} />
                            {t(`state.${row.state}`)}
                          </span>
                        </div>
                        <div className="flex w-72 shrink-0 items-center justify-end gap-0.5 max-md:order-4 max-md:w-full">
                          {owes ? (
                            <button
                              type="button"
                              onClick={() => setDialog({ kind: 'accept', row })}
                              className={`${buttonClass('primary')} whitespace-nowrap max-md:mr-1 max-md:flex-1 max-md:justify-center`}
                            >
                              <Banknote className="h-4 w-4" aria-hidden="true" />
                              {t('accept')}
                            </button>
                          ) : !row.plan ? (
                            <button
                              type="button"
                              onClick={() => setDialog({ kind: 'fee', row })}
                              className={`${buttonClass('soft')} whitespace-nowrap max-md:mr-1 max-md:flex-1 max-md:justify-center`}
                            >
                              <CalendarClock className="h-4 w-4" aria-hidden="true" />
                              {t('setFee')}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setDialog({ kind: 'history', row })}
                            aria-label={t('childHistory.open')}
                            title={t('childHistory.open')}
                            className="rounded-xl p-2.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 md:p-1.5"
                          >
                            <History className="h-5 w-5" aria-hidden="true" />
                          </button>
                          {row.month.invoiceId && (
                            <button
                              type="button"
                              onClick={() => setDialog({ kind: 'adjust', row })}
                              aria-label={t('adjustMonth')}
                              title={t('adjustMonth')}
                              className="rounded-xl p-2.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 md:p-1.5"
                            >
                              <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                            </button>
                          )}
                          {row.plan && (
                            <button
                              type="button"
                              onClick={() => setDialog({ kind: 'fee', row })}
                              aria-label={t('editFee')}
                              title={t('editFee')}
                              className="rounded-xl p-2.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 md:p-1.5"
                            >
                              <Pencil className="h-5 w-5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      ) : null}

      {dialog?.kind === 'accept' && b.board && (
        <AcceptPaymentModal
          orgId={orgId}
          row={dialog.row}
          month={b.month}
          today={b.board.today}
          onClose={() => setDialog(null)}
          onDone={() => void b.reload()}
        />
      )}
      {dialog?.kind === 'fee' && (
        <FeePlanModal
          orgId={orgId}
          row={dialog.row}
          onClose={() => setDialog(null)}
          onDone={() => void b.reload()}
        />
      )}
      {dialog?.kind === 'bulkFee' && (
        <FeePlanModal
          orgId={orgId}
          bulkCount={withoutPlan}
          onClose={() => setDialog(null)}
          onDone={() => void b.reload()}
        />
      )}
      {dialog?.kind === 'history' && (
        <ChildHistoryModal
          orgId={orgId}
          childId={dialog.row.childId}
          name={dialog.row.name}
          today={b.board?.today ?? ''}
          planFrom={dialog.row.plan?.from ?? null}
          planAmount={dialog.row.plan?.amount ?? null}
          onClose={() => setDialog(null)}
          onChanged={() => void b.reload()}
        />
      )}
      {dialog?.kind === 'settings' && (
        <PaymentSettingsModal orgId={orgId} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'adjust' && (
        <AdjustMonthModal
          orgId={orgId}
          row={dialog.row}
          month={b.month}
          onClose={() => setDialog(null)}
          onDone={() => void b.reload()}
        />
      )}
    </section>
  )
}
