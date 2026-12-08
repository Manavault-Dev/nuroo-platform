'use client'

import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, PlusCircle } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { apiClient } from '@/lib/b2b/api'
import { parseAmountInput } from '@/lib/b2b/expenseForm'

interface Props {
  orgId: string
  childId: string
  name: string
  /** today, as the server reads it: the day the charge is due unless another is chosen */
  today: string
  /** an entry fee: its text is fixed, and it is told apart from other charges */
  entryFee?: { description: string }
  onClose: () => void
  onDone: () => void
}

/** Something owed besides the monthly payment: a trip, a uniform. It joins the same board. */
export function AddChargeModal({ orgId, childId, name, today, entryFee, onClose, onDone }: Props) {
  const t = useTranslations('b2b.pages.finance.board.chargeModal')
  const uid = useId()
  // one id for this form: sending it twice adds one charge
  const requestId = useRef(
    `web-${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`
  )
  const [description, setDescription] = useState(entryFee?.description ?? '')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState(today)
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const [amountError, setAmountError] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const parsed = parseAmountInput(amount)
    const text = description.trim()
    setFailure(null)
    setDescriptionError(text ? null : t('descriptionRequired'))
    setAmountError(parsed === null ? t('amountInvalid') : null)
    if (!text || parsed === null) return
    setSaving(true)
    try {
      await apiClient.addChildCharge(orgId, childId, {
        requestId: requestId.current,
        amount: parsed,
        description: text,
        kind: entryFee ? 'entry_fee' : undefined,
        dueDate: dueDate || undefined,
      })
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
        title={entryFee ? t('entryFeeTitle') : t('title')}
        titleId={`${uid}-title`}
        subtitle={name}
        icon={PlusCircle}
        tone="violet"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          {!entryFee && (
            <Field
              label={t('description')}
              htmlFor={`${uid}-description`}
              required
              error={descriptionError}
            >
              <Input
                id={`${uid}-description`}
                autoFocus
                value={description}
                maxLength={200}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('descriptionPlaceholder')}
              />
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('amount')} htmlFor={`${uid}-amount`} required error={amountError}>
              <Input
                id={`${uid}-amount`}
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label={t('dueDate')} htmlFor={`${uid}-due`}>
              <Input
                id={`${uid}-due`}
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </Field>
          </div>
          <p className="text-sm text-gray-500">{t('hint')}</p>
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
