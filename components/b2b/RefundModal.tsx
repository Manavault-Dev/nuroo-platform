'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Info, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, inputClass, selectClass, textareaClass } from '@/components/ui/Field'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { apiClient, ApiError, type Invoice, type RefundMethod } from '@/lib/b2b/api'
import {
  REFUND_METHODS,
  checkRefundForm,
  parseAmount,
  refundableLeft,
  type RefundFormProblem,
} from '@/lib/b2b/refunds'

interface Props {
  orgId: string
  invoice: Invoice
  onClose: () => void
  /** the invoice as it is after the refund */
  onDone: (invoice: Invoice) => void
}

/**
 * Records a refund that has been (or is being) made outside Nuroo. Nuroo does not move
 * money back: the organization does it in Finik's cabinet, in cash or by transfer, and
 * writes it down here so the books and the parent's receipt agree.
 */
export function RefundModal({ orgId, invoice, onClose, onDone }: Props) {
  const t = useTranslations('b2b.pages.finance.refund')
  const locale = useLocale()
  const left = refundableLeft(invoice)
  const [amount, setAmount] = useState(String(left).replace('.', ','))
  const [reason, setReason] = useState('')
  const [method, setMethod] = useState<RefundMethod>(REFUND_METHODS[0])
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // One id for this form: pressing the button twice, or a retry after a lost answer,
  // records one refund, not two.
  const requestId = useRef(globalThis.crypto.randomUUID())

  const problem: RefundFormProblem = useMemo(
    () => checkRefundForm(invoice, { amount, reason }),
    [invoice, amount, reason]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const money = (value: number) =>
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)} KGS`

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    const parsed = parseAmount(amount)
    if (problem || parsed === null) return
    setSaving(true)
    setError(null)
    try {
      const res = await apiClient.recordRefund(orgId, invoice.id, {
        requestId: requestId.current,
        amount: parsed,
        reason: reason.trim(),
        method,
      })
      onDone(res.invoice)
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'EXCEEDS_PAID'
          ? t('errorTooMuch')
          : err instanceof ApiError && err.code === 'NOT_PAID'
            ? t('errorNotPaid')
            : t('errorFailed')
      )
      setSaving(false)
    }
  }

  const fieldError = touched && problem ? t(`problem.${problem}`, { left: money(left) }) : null

  return (
    <Modal onClose={() => !saving && onClose()} labelledBy="refund-title">
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <ModalHeader
          title={t('title')}
          titleId="refund-title"
          subtitle={`${invoice.description} · ${t('paidOf', { amount: money(invoice.amount) })}`}
          icon={Undo2}
          tone="amber"
          onClose={onClose}
          closeLabel={t('close')}
          disabled={saving}
        />

        <ModalBody>
          <div className="space-y-4">
            <div className="flex gap-2.5 rounded-2xl bg-amber-50 p-3.5 text-xs text-amber-800">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{t('notice')}</p>
            </div>

            <Field
              label={t('amount')}
              htmlFor="refund-amount"
              hint={t('left', { amount: money(left) })}
            >
              <div className="flex items-center gap-2">
                <input
                  id="refund-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  aria-invalid={touched && (problem === 'amount' || problem === 'tooMuch')}
                  className={`${inputClass} tabular-nums`}
                />
                <span className="text-sm text-gray-500">KGS</span>
              </div>
            </Field>

            <Field label={t('method')} htmlFor="refund-method">
              <select
                id="refund-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as RefundMethod)}
                className={selectClass}
              >
                {REFUND_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`methods.${m}`)}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t('reason')} htmlFor="refund-reason">
              <textarea
                id="refund-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder={t('reasonPlaceholder')}
                aria-invalid={touched && problem === 'reason'}
                className={textareaClass}
              />
            </Field>

            {(fieldError || error) && (
              <p role="alert" className="text-sm text-rose-600">
                {error ?? fieldError}
              </p>
            )}
          </div>
        </ModalBody>

        <ModalFooter>
          <Button variant="secondary" block onClick={onClose} disabled={saving}>
            {t('cancel')}
          </Button>
          <Button type="submit" block loading={saving}>
            {t('submit')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
