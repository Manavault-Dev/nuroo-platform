'use client'

import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertCircle, Banknote } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input, NativeSelect } from '@/components/ui/Field'
import {
  ApiError,
  MANUAL_PAYMENT_METHODS,
  apiClient,
  type BoardRow,
  type ManualPaymentMethod,
} from '@/lib/b2b/api'
import { amountToInput, formatMoney, parseAmountInput } from '@/lib/b2b/expenseForm'
import { monthName } from '@/lib/b2b/paymentBoard'

interface Props {
  orgId: string
  row: BoardRow
  /** the month on screen: the money pays off what was owed up to it */
  month: string
  today: string
  onClose: () => void
  onDone: () => void
}

/** The family paid: how much, how, and when. The amount is already what is owed. */
export function AcceptPaymentModal({ orgId, row, month, today, onClose, onDone }: Props) {
  const t = useTranslations('b2b.pages.finance.board.acceptModal')
  const locale = useLocale()
  const uid = useId()
  const [amount, setAmount] = useState(amountToInput(row.debt.total))
  const [method, setMethod] = useState<ManualPaymentMethod>('cash')
  // the server's own today (the organization's time), not this computer's: a payment cannot be dated ahead of it
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [amountError, setAmountError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const money = (v: number) => formatMoney(v, locale)

  const submit = async () => {
    const parsed = parseAmountInput(amount)
    setFailure(null)
    if (parsed === null) return setAmountError(t('amountInvalid'))
    if (parsed > row.debt.total) {
      return setAmountError(t('exceeds', { debt: money(row.debt.total) }))
    }
    setAmountError(null)

    setSaving(true)
    try {
      await apiClient.acceptChildPayment(orgId, row.childId, {
        month,
        amount: parsed,
        method,
        date,
        note: note.trim() || null,
      })
      onDone()
      onClose()
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined
      if (code === 'NOTHING_OWED') {
        // someone else settled it in the meantime
        setFailure(t('nothing'))
        onDone()
      } else if (code === 'EXCEEDS_DEBT') {
        // the debt changed under us: the list is reloaded, the person checks the amount again
        setFailure(t('stale'))
        onDone()
      } else {
        setFailure(t('failed'))
      }
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="md" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('title')}
        titleId={`${uid}-title`}
        subtitle={row.name}
        icon={Banknote}
        tone="emerald"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <div className="rounded-2xl bg-gray-50 px-4 py-3">
            <p className="text-xs font-medium text-gray-500">{t('owes')}</p>
            <p className="text-2xl font-bold tabular-nums text-gray-900">{money(row.debt.total)}</p>
            <ul className="mt-2 space-y-1 text-sm text-gray-600">
              {row.owing.map((i) => (
                <li key={i.id} className="flex justify-between gap-3">
                  <span>
                    {monthName(i.month, locale)}
                    {i.dueDate < today && (
                      <span className="ml-2 text-xs text-rose-600">{t('late')}</span>
                    )}
                  </span>
                  <span className="tabular-nums">{money(i.remaining)}</span>
                </li>
              ))}
            </ul>
          </div>

          <Field label={t('amount')} htmlFor={`${uid}-amount`} required error={amountError}>
            <div className="flex gap-2">
              <Input
                id={`${uid}-amount`}
                inputMode="decimal"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setAmount(amountToInput(row.debt.total))}
                className={`${buttonClass('soft')} shrink-0 whitespace-nowrap`}
              >
                {t('all')}
              </button>
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('method')} htmlFor={`${uid}-method`}>
              <NativeSelect
                id={`${uid}-method`}
                value={method}
                onChange={(e) => setMethod(e.target.value as ManualPaymentMethod)}
              >
                {MANUAL_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`methods.${m}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t('date')} htmlFor={`${uid}-date`}>
              <Input
                id={`${uid}-date`}
                type="date"
                max={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          </div>

          <Field label={t('note')} htmlFor={`${uid}-note`}>
            <Input
              id={`${uid}-note`}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('notePlaceholder')}
            />
          </Field>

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
          onClick={submit}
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
