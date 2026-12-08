'use client'

import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input, NativeSelect } from '@/components/ui/Field'
import {
  ApiError,
  EXPENSE_PAYMENT_METHODS,
  apiClient,
  type ExpensePaymentMethod,
  type RecurringExpense,
} from '@/lib/b2b/api'
import { amountToInput, formatDay, parseAmountInput, todayDay } from '@/lib/b2b/expenseForm'

interface Props {
  orgId: string
  payment: RecurringExpense
  onClose: () => void
  /** Something changed (paid, or found already paid): load the lists again. */
  onDone: () => void
}

/** Confirm a payment was made — with the amount and day it really was, which may differ. */
export function PayRecurringModal({ orgId, payment, onClose, onDone }: Props) {
  const t = useTranslations('b2b.pages.finance.expenses.recurring')
  const te = useTranslations('b2b.pages.finance.expenses')
  const locale = useLocale()
  const uid = useId()

  const [amount, setAmount] = useState(amountToInput(payment.amount))
  const [date, setDate] = useState(todayDay())
  const [method, setMethod] = useState<ExpensePaymentMethod>(payment.paymentMethod)
  const [amountError, setAmountError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    const parsed = parseAmountInput(amount)
    setAmountError(parsed === null ? te('form.amountInvalid') : null)
    setFailure(null)
    if (parsed === null || !date) return

    setSaving(true)
    try {
      await apiClient.payRecurringExpense(orgId, payment.id, {
        dueDate: payment.nextDueDate,
        amount: parsed,
        date,
        paymentMethod: method,
      })
      onDone()
      onClose()
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined
      if (code === 'ALREADY_HANDLED') {
        // another click or another person got there first: show the list as it is now
        setFailure(t('payModal.already'))
        onDone()
      } else if (code === 'CATEGORY_ARCHIVED') {
        setFailure(t('payModal.archivedCategory'))
      } else {
        setFailure(t('payModal.failed'))
      }
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="md" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('payModal.title')}
        titleId={`${uid}-title`}
        subtitle={[
          payment.title,
          t('payModal.dueFor', { date: formatDay(payment.nextDueDate, locale) }),
        ]
          .filter(Boolean)
          .join(' · ')}
        icon={CheckCircle2}
        tone="emerald"
        onClose={onClose}
        closeLabel={te('form.cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={`${t('payModal.amount')} (KGS)`}
              htmlFor={`${uid}-amount`}
              error={amountError}
            >
              <Input
                id={`${uid}-amount`}
                inputMode="decimal"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label={t('payModal.date')} htmlFor={`${uid}-date`}>
              <Input
                id={`${uid}-date`}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          </div>
          <Field label={t('payModal.method')} htmlFor={`${uid}-method`}>
            <NativeSelect
              id={`${uid}-method`}
              value={method}
              onChange={(e) => setMethod(e.target.value as ExpensePaymentMethod)}
            >
              {EXPENSE_PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {te(`methods.${m}`)}
                </option>
              ))}
            </NativeSelect>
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
          {te('form.cancel')}
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          className={buttonClass('primary', true)}
        >
          {saving && <Spinner size="sm" className="!text-white" />}
          {t('payModal.confirm')}
        </button>
      </ModalFooter>
    </Modal>
  )
}
