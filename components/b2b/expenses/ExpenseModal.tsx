'use client'

import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, ExternalLink, Paperclip, Receipt, Trash2 } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/Field'
import {
  EXPENSE_PAYMENT_METHODS,
  apiClient,
  type Branch,
  type Expense,
  type ExpenseCategory,
  type ExpensePaymentMethod,
} from '@/lib/b2b/api'
import {
  RECEIPT_ACCEPT,
  amountToInput,
  parseAmountInput,
  receiptProblem,
  todayDay,
} from '@/lib/b2b/expenseForm'
import { openExpenseReceipt } from './openExpenseReceipt'
import { soleBranchId } from '@/lib/b2b/branches'

interface Props {
  orgId: string
  /** null: a new expense */
  expense: Expense | null
  categories: ExpenseCategory[]
  branches: Branch[]
  /** The branch picked on the page, so a new expense starts in it. */
  defaultBranchId: string
  onClose: () => void
  /** The list should be loaded again: something was saved. */
  onSaved: () => void
}

type Errors = Partial<Record<'amount' | 'date' | 'category' | 'file', string>>

export function ExpenseModal({
  orgId,
  expense,
  categories,
  branches,
  defaultBranchId,
  onClose,
  onSaved,
}: Props) {
  const t = useTranslations('b2b.pages.finance.expenses')
  const uid = useId()
  const fileInput = useRef<HTMLInputElement>(null)

  // Once the expense is saved but its receipt is not, the window stays open on the saved
  // expense, so the person only has to attach the file again.
  const [current, setCurrent] = useState<Expense | null>(expense)
  const [amount, setAmount] = useState(expense ? amountToInput(expense.amount) : '')
  const [date, setDate] = useState(expense?.date ?? todayDay())
  const [categoryId, setCategoryId] = useState(expense?.categoryId ?? '')
  const [branchId, setBranchId] = useState(
    expense ? (expense.branchId ?? '') : defaultBranchId || soleBranchId(branches)
  )
  const [method, setMethod] = useState<ExpensePaymentMethod>(expense?.paymentMethod ?? 'cash')
  const [counterparty, setCounterparty] = useState(expense?.counterparty ?? '')
  const [comment, setComment] = useState(expense?.comment ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [dropReceipt, setDropReceipt] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // An archived category stays selectable for an expense that already has it.
  const choices = categories.filter((c) => !c.archived || c.id === current?.categoryId)
  const receipt = current?.receipt && !dropReceipt ? current.receipt : null

  const pickFile = (picked: File | undefined) => {
    if (!picked) return
    const problem = receiptProblem(picked)
    if (problem) {
      setErrors((e) => ({
        ...e,
        file: problem === 'too_large' ? t('form.fileTooLarge') : t('form.fileWrongType'),
      }))
      return
    }
    setErrors((e) => ({ ...e, file: undefined }))
    setFile(picked)
    setDropReceipt(false)
  }

  const submit = async () => {
    const parsed = parseAmountInput(amount)
    const next: Errors = {}
    if (parsed === null) next.amount = t('form.amountInvalid')
    if (!date) next.date = t('form.dateRequired')
    if (!categoryId) next.category = t('form.categoryRequired')
    setErrors(next)
    setFailure(null)
    if (Object.keys(next).length > 0 || parsed === null) return

    setSaving(true)
    let saved = current
    try {
      const body = {
        amount: parsed,
        date,
        categoryId,
        branchId: branchId || null,
        paymentMethod: method,
        counterparty: counterparty.trim() || null,
        comment: comment.trim() || null,
      }
      saved = saved
        ? await apiClient.updateExpense(orgId, saved.id, body)
        : await apiClient.createExpense(orgId, body)
      setCurrent(saved)
    } catch {
      setFailure(t('form.saveFailed'))
      setSaving(false)
      return
    }

    try {
      if (file) saved = await apiClient.uploadExpenseReceipt(orgId, saved.id, file)
      else if (dropReceipt && saved.receipt) await apiClient.deleteExpenseReceipt(orgId, saved.id)
    } catch {
      setCurrent(saved)
      setFile(null)
      setDropReceipt(false)
      setFailure(t('form.receiptFailed'))
      setSaving(false)
      onSaved()
      return
    }
    setSaving(false)
    onSaved()
    onClose()
  }

  const openReceipt = async () => {
    if (!current) return
    try {
      await openExpenseReceipt(orgId, current.id)
    } catch {
      setFailure(t('form.receiptOpenFailed'))
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="lg" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={expense || current ? t('form.editTitle') : t('form.addTitle')}
        titleId={`${uid}-title`}
        icon={Receipt}
        tone="amber"
        onClose={onClose}
        closeLabel={t('form.cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={`${t('form.amount')} (KGS)`}
              htmlFor={`${uid}-amount`}
              required
              error={errors.amount}
            >
              <Input
                id={`${uid}-amount`}
                inputMode="decimal"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label={t('form.date')} htmlFor={`${uid}-date`} required error={errors.date}>
              <Input
                id={`${uid}-date`}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          </div>

          <Field
            label={t('form.category')}
            htmlFor={`${uid}-category`}
            required
            error={errors.category}
          >
            <NativeSelect
              id={`${uid}-category`}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">{t('form.categoryPlaceholder')}</option>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('form.paymentMethod')} htmlFor={`${uid}-method`}>
              <NativeSelect
                id={`${uid}-method`}
                value={method}
                onChange={(e) => setMethod(e.target.value as ExpensePaymentMethod)}
              >
                {EXPENSE_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`methods.${m}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {branches.length > 1 && (
              <Field label={t('form.branch')} htmlFor={`${uid}-branch`}>
                <NativeSelect
                  id={`${uid}-branch`}
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                >
                  <option value="">{t('wholeOrg')}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
          </div>

          <Field label={t('form.counterparty')} htmlFor={`${uid}-who`}>
            <Input
              id={`${uid}-who`}
              maxLength={200}
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder={t('form.counterpartyPlaceholder')}
            />
          </Field>

          <Field label={t('form.comment')} htmlFor={`${uid}-comment`}>
            <Textarea
              id={`${uid}-comment`}
              rows={2}
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </Field>

          <Field label={t('form.receipt')} hint={t('form.receiptHint')} error={errors.file}>
            <input
              ref={fileInput}
              type="file"
              accept={RECEIPT_ACCEPT}
              className="hidden"
              onChange={(e) => {
                pickFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              {file ? (
                <span className="inline-flex max-w-full items-center gap-2 rounded-2xl bg-primary-50 px-3 py-2 text-sm text-primary-800">
                  <Paperclip className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    aria-label={t('form.remove')}
                    className="shrink-0 text-primary-500 hover:text-primary-700"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </span>
              ) : receipt ? (
                <>
                  <button type="button" onClick={openReceipt} className={buttonClass('soft')}>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    <span className="max-w-[12rem] truncate">{receipt.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDropReceipt(true)}
                    className={buttonClass('secondary')}
                  >
                    {t('form.remove')}
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className={buttonClass('secondary')}
              >
                <Paperclip className="h-4 w-4" aria-hidden="true" />
                {file || receipt ? t('form.replace') : t('form.attach')}
              </button>
            </div>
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
          {t('form.cancel')}
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          className={buttonClass('primary', true)}
        >
          {saving && <Spinner size="sm" className="!text-white" />}
          {t('form.save')}
        </button>
      </ModalFooter>
    </Modal>
  )
}
