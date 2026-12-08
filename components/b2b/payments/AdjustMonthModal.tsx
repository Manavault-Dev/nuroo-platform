'use client'

import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertCircle, SlidersHorizontal } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { ApiError, apiClient, type BoardRow } from '@/lib/b2b/api'
import { amountToInput, formatMoney } from '@/lib/b2b/expenseForm'
import { monthName } from '@/lib/b2b/paymentBoard'

interface Props {
  orgId: string
  row: BoardRow
  month: string
  onClose: () => void
  onDone: () => void
}

/** Change what this one month asks of a child: a discount, days off. 0 means not charged. */
export function AdjustMonthModal({ orgId, row, month, onClose, onDone }: Props) {
  const t = useTranslations('b2b.pages.finance.board.adjustModal')
  const locale = useLocale()
  const uid = useId()
  const [amount, setAmount] = useState(amountToInput(row.month.charged))
  const [note, setNote] = useState('')
  const [amountError, setAmountError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    // zero is allowed here, unlike an expense: "this month is not charged"
    const cleaned = amount.replace(/[\s  ]/g, '').replace(',', '.')
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return setAmountError(t('amountInvalid'))
    const parsed = Number(cleaned)
    if (parsed < row.month.paid) {
      return setAmountError(t('below', { paid: formatMoney(row.month.paid, locale) }))
    }
    setAmountError(null)
    if (!row.month.invoiceId) return
    setSaving(true)
    setFailure(null)
    try {
      await apiClient.adjustChargeAmount(orgId, row.month.invoiceId, {
        amount: parsed,
        note: note.trim() || null,
      })
      onDone()
      onClose()
    } catch (err) {
      setFailure(
        err instanceof ApiError && err.code === 'BELOW_PAID'
          ? t('below', { paid: formatMoney(row.month.paid, locale) })
          : t('failed')
      )
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="md" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('title', { month: monthName(month, locale) })}
        titleId={`${uid}-title`}
        subtitle={row.name}
        icon={SlidersHorizontal}
        tone="amber"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <Field label={t('amount')} htmlFor={`${uid}-amount`} hint={t('hint')} error={amountError}>
            <Input
              id={`${uid}-amount`}
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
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
