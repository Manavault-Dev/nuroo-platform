'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { Info, Loader2, X } from 'lucide-react'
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

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={() => !saving && onClose()}
        aria-hidden="true"
      />
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-title"
        className="relative flex max-h-[90vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 id="refund-title" className="text-lg font-semibold text-gray-900">
            {t('title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t('close')}
            className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4">
          <p className="text-sm text-gray-500">
            {invoice.description} · {t('paidOf', { amount: money(invoice.amount) })}
          </p>

          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{t('notice')}</p>
          </div>

          <div>
            <label htmlFor="refund-amount" className="block text-sm font-medium text-gray-700">
              {t('amount')}
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="refund-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={touched && (problem === 'amount' || problem === 'tooMuch')}
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm tabular-nums"
              />
              <span className="text-sm text-gray-500">KGS</span>
            </div>
            <p className="mt-1 text-xs text-gray-400">{t('left', { amount: money(left) })}</p>
          </div>

          <div>
            <label htmlFor="refund-method" className="block text-sm font-medium text-gray-700">
              {t('method')}
            </label>
            <select
              id="refund-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as RefundMethod)}
              className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
            >
              {REFUND_METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(`methods.${m}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="refund-reason" className="block text-sm font-medium text-gray-700">
              {t('reason')}
            </label>
            <textarea
              id="refund-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder={t('reasonPlaceholder')}
              aria-invalid={touched && problem === 'reason'}
              className="mt-1 w-full resize-none rounded-xl border border-gray-200 px-3 py-2.5 text-sm"
            />
          </div>

          {(fieldError || error) && (
            <p role="alert" className="text-sm text-rose-600">
              {error ?? fieldError}
            </p>
          )}
        </div>

        <div className="flex gap-2 border-t border-gray-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t('submit')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
