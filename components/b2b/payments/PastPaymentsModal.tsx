'use client'

import { useId, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertCircle, CalendarPlus } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input, NativeSelect } from '@/components/ui/Field'
import {
  MANUAL_PAYMENT_METHODS,
  apiClient,
  type Invoice,
  type ManualPaymentMethod,
} from '@/lib/b2b/api'
import { amountToInput, formatMoney, parseAmountInput } from '@/lib/b2b/expenseForm'
import { monthName } from '@/lib/b2b/paymentBoard'
import { pastMonthList } from '@/lib/b2b/pastPayments'

interface Props {
  orgId: string
  childId: string
  name: string
  today: string
  invoices: Invoice[]
  /** the first month the child's plan charges, and what it asks, when the child has a plan */
  planFrom?: string | null
  planAmount?: number | null
  /** the day the child was admitted, when known: the list reaches back to its month */
  admission?: string | null
  onClose: () => void
  onDone: () => void
}

/**
 * Enter what a child paid before the center used the system, the way a spreadsheet is filled:
 * every past month is already in the list, tick the ones that were paid. The amount is the
 * child's usual one and can be changed for a month. One press saves them all, each as paid on the
 * day it fell due. The month still going is paid the usual way, with "Accept payment".
 */
export function PastPaymentsModal({
  orgId,
  childId,
  name,
  today,
  invoices,
  planFrom = null,
  planAmount = null,
  admission = null,
  onClose,
  onDone,
}: Props) {
  const t = useTranslations('b2b.pages.childProfile.finance.past')
  const tm = useTranslations('b2b.pages.finance.board.acceptModal.methods')
  const locale = useLocale()
  const uid = useId()

  const [earlier, setEarlier] = useState(0)
  const rows = useMemo(
    () => pastMonthList({ today, admission, planFrom, invoices, earlier }),
    [today, admission, planFrom, invoices, earlier]
  )
  const [usual, setUsual] = useState(planAmount ? amountToInput(planAmount) : '')
  // an amount typed for one month, which stays when the usual one changes
  const [custom, setCustom] = useState<Record<string, string>>({})
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [method, setMethod] = useState<ManualPaymentMethod>('cash')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const open = rows.filter((r) => r.state !== 'paid')
  const allPicked = open.length > 0 && open.every((r) => picked.has(r.month))
  const amountText = (month: string) => custom[month] ?? usual

  const toggle = (month: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(month)) next.delete(month)
      else next.add(month)
      return next
    })

  const chosen = rows.filter((r) => picked.has(r.month))
  const amountOf = (r: (typeof rows)[number]) =>
    r.state === 'owed' ? r.left : parseAmountInput(amountText(r.month))
  const total = chosen.reduce((sum, r) => sum + (amountOf(r) ?? 0), 0)

  const save = async () => {
    setProblem(null)
    if (chosen.some((r) => amountOf(r) === null)) return setProblem(t('amountInvalid'))
    setSaving(true)
    try {
      await apiClient.recordPastPayments(orgId, childId, {
        months: chosen.filter((r) => r.state === 'owed').map((r) => r.month),
        entries: chosen
          .filter((r) => r.state === 'none')
          .map((r) => ({ month: r.month, amount: amountOf(r) as number })),
        method,
      })
      onDone()
      onClose()
    } catch {
      setProblem(t('failed'))
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="md" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('title')}
        titleId={`${uid}-title`}
        subtitle={name}
        icon={CalendarPlus}
        tone="violet"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <p className="text-sm text-gray-600">{t('hint')}</p>

          {rows.length === 0 ? (
            <p className="rounded-2xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">
              {t('empty')}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-40">
                  <Field label={t('usual')} htmlFor={`${uid}-usual`}>
                    <Input
                      id={`${uid}-usual`}
                      inputMode="decimal"
                      value={usual}
                      disabled={saving}
                      onChange={(e) => setUsual(e.target.value)}
                      placeholder="0"
                    />
                  </Field>
                </div>
                {open.length > 1 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setPicked(allPicked ? new Set() : new Set(open.map((r) => r.month)))
                    }
                    className="min-h-[44px] pb-2 text-sm font-semibold text-primary-600 hover:underline"
                  >
                    {allPicked ? t('clearAll') : t('pickAll')}
                  </button>
                )}
              </div>

              <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-100">
                {rows.map((r) => {
                  const on = picked.has(r.month)
                  const paid = r.state === 'paid'
                  return (
                    <li
                      key={r.month}
                      className={`flex min-h-[56px] items-center gap-3 px-4 py-2 ${on ? 'bg-primary-50/50' : ''}`}
                    >
                      <label
                        className={`flex flex-1 items-center gap-3 ${paid ? 'opacity-60' : 'cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          className="h-5 w-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                          checked={paid || on}
                          disabled={paid || saving}
                          onChange={() => toggle(r.month)}
                        />
                        <span className="text-base font-medium first-letter:uppercase text-gray-900">
                          {monthName(r.month, locale)}
                        </span>
                      </label>
                      {paid ? (
                        <span className="text-sm text-gray-500">{t('paid')}</span>
                      ) : r.state === 'owed' ? (
                        <span className="text-sm tabular-nums text-gray-600">
                          {formatMoney(r.left, locale)}
                        </span>
                      ) : (
                        <Input
                          aria-label={`${monthName(r.month, locale)}: ${t('usual')}`}
                          inputMode="decimal"
                          className="!w-28 text-right"
                          value={amountText(r.month)}
                          disabled={saving}
                          onChange={(e) => {
                            setCustom((prev) => ({ ...prev, [r.month]: e.target.value }))
                            setPicked((prev) => new Set(prev).add(r.month))
                          }}
                          placeholder="0"
                        />
                      )}
                    </li>
                  )
                })}
              </ul>

              {!admission && (
                <button
                  type="button"
                  onClick={() => setEarlier((n) => n + 1)}
                  className="text-sm font-semibold text-primary-600 hover:underline"
                >
                  {t('earlier')}
                </button>
              )}

              <Field label={t('method')} htmlFor={`${uid}-method`}>
                <NativeSelect
                  id={`${uid}-method`}
                  value={method}
                  onChange={(e) => setMethod(e.target.value as ManualPaymentMethod)}
                >
                  {MANUAL_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {tm(m)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </>
          )}

          {problem && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{problem}</span>
            </div>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className={buttonClass('secondary', true)}
        >
          {t('cancel')}
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || chosen.length === 0}
          className={buttonClass('primary', true)}
        >
          {saving && <Spinner size="sm" className="!text-white" />}
          {chosen.length > 0
            ? t('save', { count: chosen.length, amount: formatMoney(total, locale) })
            : t('saveEmpty')}
        </button>
      </ModalFooter>
    </Modal>
  )
}
