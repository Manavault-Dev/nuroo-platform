'use client'

import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertCircle, CalendarClock } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input, NativeSelect } from '@/components/ui/Field'
import { apiClient, type BoardRow } from '@/lib/b2b/api'
import { amountToInput, parseAmountInput } from '@/lib/b2b/expenseForm'
import { monthName } from '@/lib/b2b/paymentBoard'
import { defaultPlanStart, monthOfDay, planStartOptions } from '@/lib/b2b/pastPayments'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

interface Props {
  orgId: string
  /** one child; leave out to set the same plan for every child who has none */
  row?: BoardRow
  /** how many children the plan is given to, when no row is passed */
  bulkCount?: number
  /**
   * Today (YYYY-MM-DD) and the child's admission day, when known: they let the plan start in an
   * earlier month, by default the month the child was admitted. Left out, the plan keeps the
   * month it already starts in.
   */
  today?: string
  admission?: string | null
  onClose: () => void
  onDone: () => void
}

/** What a child pays each month and the day it is due. Charges then appear by themselves. */
export function FeePlanModal({
  orgId,
  row,
  bulkCount = 0,
  today,
  admission = null,
  onClose,
  onDone,
}: Props) {
  const t = useTranslations('b2b.pages.finance.board.feeModal')
  const locale = useLocale()
  const { confirm } = useAlert()
  const uid = useId()
  const [amount, setAmount] = useState(row?.plan ? amountToInput(row.plan.amount) : '')
  const [day, setDay] = useState(row?.plan?.dueDay ?? 10)
  const showFrom = !!row && !!today
  const [from, setFrom] = useState(
    today ? defaultPlanStart({ today, admission, current: row?.plan?.from }) : ''
  )
  const startOptions = today ? planStartOptions({ today, admission, current: row?.plan?.from }) : []
  const [amountError, setAmountError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const parsed = parseAmountInput(amount)
    setFailure(null)
    if (parsed === null) return setAmountError(t('amountInvalid'))
    setAmountError(null)
    setSaving(true)
    try {
      if (row)
        await apiClient.setChildFee(orgId, row.childId, {
          amount: parsed,
          dueDay: day,
          // keep the month it already starts in when the start is not asked here
          ...(showFrom ? { from } : row.plan?.from ? { from: row.plan.from } : {}),
        })
      else await apiClient.setFeeForAll(orgId, { amount: parsed, dueDay: day })
      onDone()
      onClose()
    } catch {
      setFailure(t('failed'))
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!row) return
    const ok = await confirm(t('removeConfirm', { name: row.name }), {
      title: t('removeTitle'),
      confirmLabel: t('remove'),
    })
    if (!ok) return
    setSaving(true)
    try {
      await apiClient.clearChildFee(orgId, row.childId)
      onDone()
      onClose()
    } catch {
      setFailure(t('failed'))
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="md" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={row ? t('title') : t('bulkTitle')}
        titleId={`${uid}-title`}
        subtitle={row ? row.name : t('bulkSubtitle', { count: bulkCount })}
        icon={CalendarClock}
        tone="violet"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('amount')} htmlFor={`${uid}-amount`} required error={amountError}>
              <Input
                id={`${uid}-amount`}
                inputMode="decimal"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label={t('day')} htmlFor={`${uid}-day`}>
              <NativeSelect
                id={`${uid}-day`}
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <p className="text-sm text-gray-500">{t('dayHint')}</p>
          {showFrom && today && (
            <>
              <Field label={t('from')} htmlFor={`${uid}-from`}>
                <NativeSelect
                  id={`${uid}-from`}
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                >
                  {startOptions.map((m) => (
                    <option key={m} value={m}>
                      {monthName(m, locale)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <p className="text-sm text-gray-500">
                {monthOfDay(admission)
                  ? t('fromHintAdmission', {
                      month: monthName(monthOfDay(admission) as string, locale),
                    })
                  : t('fromHintNoAdmission')}
              </p>
              {from < today.slice(0, 7) && (
                <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  {t('fromPastWarning')}
                </p>
              )}
            </>
          )}
          {failure && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{failure}</span>
            </div>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        {row?.plan ? (
          <button
            type="button"
            onClick={() => void remove()}
            disabled={saving}
            className={`${buttonClass('secondary', true)} !text-rose-600`}
          >
            {t('remove')}
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={buttonClass('secondary', true)}
          >
            {t('cancel')}
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className={buttonClass('primary', true)}
        >
          {saving && <Spinner size="sm" className="!text-white" />}
          {t('save')}
        </button>
      </ModalFooter>
    </Modal>
  )
}
