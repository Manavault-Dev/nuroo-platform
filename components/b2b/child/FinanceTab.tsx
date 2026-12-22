'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { CalendarPlus, HandCoins, History, Plus } from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { buttonClass } from '@/components/ui/Button'
import { AddChargeModal } from '@/components/b2b/payments/AddChargeModal'
import { ChildHistoryModal } from '@/components/b2b/payments/ChildHistoryModal'
import { FeePlanModal } from '@/components/b2b/payments/FeePlanModal'
import { PastPaymentsModal } from '@/components/b2b/payments/PastPaymentsModal'
import { apiClient, type BoardRow, type Invoice } from '@/lib/b2b/api'
import { entryFeeOf, financeFigures } from '@/lib/b2b/childProfile'
import { formatMoney } from '@/lib/b2b/expenseForm'

const BADGE: Record<string, string> = {
  paid: 'bg-emerald-100 text-emerald-700',
  pending: 'bg-sky-100 text-sky-700',
  upcoming: 'bg-sky-100 text-sky-700',
  overdue: 'bg-rose-100 text-rose-700',
  failed: 'bg-rose-100 text-rose-700',
  expired: 'bg-gray-100 text-gray-500',
  canceled: 'bg-gray-100 text-gray-500',
}

/**
 * The money of one child in one place: what they pay each month, what is owed, the entry fee, and
 * every charge with the day it was paid. Payments themselves are taken on the Finance page.
 */
export function FinanceTab({
  orgId,
  childId,
  name,
  admission = null,
}: {
  orgId: string
  childId: string
  name: string
  /** the day the child was admitted, when it is known: debt is counted from its month */
  admission?: string | null
}) {
  const t = useTranslations('b2b.pages.childProfile.finance')
  const tc = useTranslations('b2b.pages.childProfile')
  const locale = useLocale()
  const [row, setRow] = useState<BoardRow | null>(null)
  const [invoices, setInvoices] = useState<Invoice[] | null>(null)
  const [today, setToday] = useState('')
  const [failed, setFailed] = useState(false)
  const [modal, setModal] = useState<'plan' | 'fee' | 'history' | 'past' | null>(null)
  const money = (v: number) => formatMoney(v, locale)
  const day = (d: string) =>
    new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const [board, list] = await Promise.all([
        apiClient.getPaymentBoard(orgId),
        apiClient.getInvoices(orgId),
      ])
      setToday(board.today)
      setRow(board.rows.find((r) => r.childId === childId) ?? null)
      setInvoices(
        (list.invoices ?? [])
          .filter((i) => i.childId === childId)
          .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
      )
    } catch {
      setFailed(true)
    }
  }, [orgId, childId])

  useEffect(() => {
    void load()
  }, [load])

  const view = useMemo(
    () =>
      invoices && today
        ? { fee: entryFeeOf(invoices), figures: financeFigures(invoices, today) }
        : null,
    [invoices, today]
  )

  if (failed) {
    return (
      <p className="text-sm text-red-700">
        {tc('failed')}{' '}
        <button type="button" onClick={() => void load()} className="font-semibold underline">
          {tc('retry')}
        </button>
      </p>
    )
  }
  if (!invoices || !view) return <PageSpinner />

  const { fee, figures } = view
  const feePaid = fee?.status === 'paid'
  const feeOverdue = !!fee && !feePaid && fee.dueDate < today
  const statusOf = (i: Invoice) =>
    i.status === 'pending' && i.dueDate < today ? 'overdue' : i.status
  const card = 'rounded-3xl border border-gray-100 bg-white p-5 shadow-sm'
  const label = 'text-xs font-semibold uppercase tracking-wide text-gray-400'

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <section className={card}>
          <p className={label}>{t('plan')}</p>
          {row?.plan ? (
            <>
              <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900">
                {money(row.plan.amount)}
              </p>
              <p className="text-sm text-gray-500">{t('planDue', { day: row.plan.dueDay })}</p>
            </>
          ) : (
            <p className="mt-1 text-sm text-gray-400">{t('noPlan')}</p>
          )}
          {row && (
            <button
              type="button"
              onClick={() => setModal('plan')}
              className="-mb-2 mt-1 py-2 text-sm font-semibold text-primary-600 hover:underline"
            >
              {row.plan ? t('changePlan') : t('setPlan')}
            </button>
          )}
        </section>

        <section className={card}>
          <p className={label}>{t('owed')}</p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              figures.owed > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {figures.owed > 0 ? money(figures.owed) : t('noDebt')}
          </p>
          {figures.owed > 0 && row?.plan?.from && (
            <button
              type="button"
              onClick={() => setModal('past')}
              className="mt-1 py-1 text-left text-sm font-semibold text-primary-600 hover:underline"
            >
              {t('past.open')}
            </button>
          )}
          <p className="mt-2 text-sm text-gray-500">
            {t('lastPayment')}:{' '}
            <span className="font-semibold text-gray-800">
              {figures.lastPaidOn ? day(figures.lastPaidOn) : t('noPayments')}
            </span>
          </p>
        </section>

        <section className={card}>
          <p className={label}>{t('entryFee.title')}</p>
          {fee ? (
            <>
              <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900">
                {money(fee.amount)}
              </p>
              <p
                className={`text-sm ${
                  feePaid ? 'text-emerald-700' : feeOverdue ? 'text-rose-700' : 'text-gray-500'
                }`}
              >
                {feePaid
                  ? t('entryFee.paidOn', { date: day(fee.paidAt ?? fee.dueDate) })
                  : (fee.paidAmount ?? 0) > 0
                    ? t('entryFee.partial', {
                        paid: money(fee.paidAmount ?? 0),
                        amount: money(fee.amount),
                      })
                    : feeOverdue
                      ? t('entryFee.overdue', { date: day(fee.dueDate) })
                      : t('entryFee.waiting', { date: day(fee.dueDate) })}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-gray-400">{t('entryFee.none')}</p>
              <button
                type="button"
                onClick={() => setModal('fee')}
                className="-mb-2 mt-1 inline-flex items-center gap-1 py-2 text-sm font-semibold text-primary-600 hover:underline"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('entryFee.add')}
              </button>
            </>
          )}
        </section>
      </div>

      <section className={card}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <HandCoins className="h-5 w-5 text-teal-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-gray-900">{t('history.title')}</h2>
          <button
            type="button"
            onClick={() => setModal('past')}
            className={`${buttonClass('secondary')} ml-auto`}
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            {t('past.button')}
          </button>
          <button
            type="button"
            onClick={() => setModal('history')}
            className={buttonClass('secondary')}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            {t('history.openAll')}
          </button>
        </div>
        {invoices.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">{t('history.empty')}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {invoices.map((i) => {
              const status = statusOf(i)
              const paid = i.status === 'paid' ? i.amount : (i.paidAmount ?? 0)
              return (
                <li key={i.id} className="flex items-start gap-3 py-3 sm:items-center sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold first-letter:uppercase text-gray-900 sm:truncate">
                      {i.periodStart
                        ? new Date(`${i.periodStart}T12:00:00`).toLocaleDateString(locale, {
                            month: 'long',
                            year: 'numeric',
                          })
                        : i.description}
                    </p>
                    <p className="text-xs text-gray-500">
                      {i.status === 'paid' && i.paidAt
                        ? t('history.paidOn', { date: day(i.paidAt) })
                        : paid > 0
                          ? t('history.paidPart', { paid: money(paid) })
                          : t('history.due', { date: day(i.dueDate) })}
                    </p>
                  </div>
                  {/* on a phone the amount sits above its state, on the right */}
                  <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
                    <p className="text-right text-sm font-semibold tabular-nums text-gray-900 sm:w-28">
                      {money(i.amount)}
                    </p>
                    <span
                      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE[status] ?? BADGE.expired}`}
                    >
                      {t(`status.${status}`)}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {modal === 'plan' && row && (
        <FeePlanModal
          orgId={orgId}
          row={row}
          today={today}
          admission={admission}
          onClose={() => setModal(null)}
          onDone={() => void load()}
        />
      )}
      {modal === 'past' && (
        <PastPaymentsModal
          orgId={orgId}
          childId={childId}
          name={name}
          today={today}
          invoices={invoices}
          planFrom={row?.plan?.from ?? null}
          planAmount={row?.plan?.amount ?? null}
          admission={admission}
          onClose={() => setModal(null)}
          onDone={() => void load()}
        />
      )}
      {modal === 'fee' && (
        <AddChargeModal
          orgId={orgId}
          childId={childId}
          name={name}
          today={today}
          entryFee={{ description: t('entryFee.preset') }}
          onClose={() => setModal(null)}
          onDone={() => void load()}
        />
      )}
      {modal === 'history' && (
        <ChildHistoryModal
          orgId={orgId}
          childId={childId}
          name={name}
          today={today}
          onClose={() => setModal(null)}
          onChanged={() => void load()}
        />
      )}
    </div>
  )
}
