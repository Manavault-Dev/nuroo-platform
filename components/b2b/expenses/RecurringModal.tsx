'use client'

import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, Repeat } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input, NativeSelect } from '@/components/ui/Field'
import {
  EXPENSE_PAYMENT_METHODS,
  apiClient,
  type Branch,
  type ExpenseCategory,
  type ExpensePaymentMethod,
  type RecurringExpense,
} from '@/lib/b2b/api'
import { amountToInput, parseAmountInput, todayDay } from '@/lib/b2b/expenseForm'
import { soleBranchId } from '@/lib/b2b/branches'

/** How long before the day a payment is reminded of. */
const REMIND_CHOICES = [0, 1, 3, 7, 14] as const

interface Props {
  orgId: string
  /** null: a new regular payment */
  payment: RecurringExpense | null
  categories: ExpenseCategory[]
  branches: Branch[]
  defaultBranchId: string
  onClose: () => void
  onSaved: () => void
}

type Errors = Partial<Record<'amount' | 'date' | 'category', string>>

export function RecurringModal({
  orgId,
  payment,
  categories,
  branches,
  defaultBranchId,
  onClose,
  onSaved,
}: Props) {
  const t = useTranslations('b2b.pages.finance.expenses.recurring')
  const te = useTranslations('b2b.pages.finance.expenses')
  const uid = useId()

  const [title, setTitle] = useState(payment?.title ?? '')
  const [amount, setAmount] = useState(payment ? amountToInput(payment.amount) : '')
  const [categoryId, setCategoryId] = useState(payment?.categoryId ?? '')
  const [branchId, setBranchId] = useState(
    payment ? (payment.branchId ?? '') : defaultBranchId || soleBranchId(branches)
  )
  const [method, setMethod] = useState<ExpensePaymentMethod>(
    payment?.paymentMethod ?? 'bank_transfer'
  )
  const [counterparty, setCounterparty] = useState(payment?.counterparty ?? '')
  const [dueDate, setDueDate] = useState(payment?.nextDueDate ?? todayDay())
  const [remind, setRemind] = useState<number>(payment?.remindDaysBefore ?? 3)
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // An archived category stays selectable for a payment that already has it.
  const choices = categories.filter((c) => !c.archived || c.id === payment?.categoryId)

  const submit = async () => {
    const parsed = parseAmountInput(amount)
    const next: Errors = {}
    if (parsed === null) next.amount = te('form.amountInvalid')
    if (!dueDate) next.date = te('form.dateRequired')
    if (!categoryId) next.category = te('form.categoryRequired')
    setErrors(next)
    setFailure(null)
    if (Object.keys(next).length > 0 || parsed === null) return

    setSaving(true)
    try {
      const common = {
        title: title.trim() || null,
        amount: parsed,
        categoryId,
        branchId: branchId || null,
        paymentMethod: method,
        counterparty: counterparty.trim() || null,
        remindDaysBefore: remind,
      }
      if (payment) {
        await apiClient.updateRecurringExpense(orgId, payment.id, {
          ...common,
          nextDueDate: dueDate,
        })
      } else {
        await apiClient.createRecurringExpense(orgId, { ...common, firstDueDate: dueDate })
      }
      onSaved()
      onClose()
    } catch {
      setFailure(t('form.saveFailed'))
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="lg" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={payment ? t('form.editTitle') : t('form.addTitle')}
        titleId={`${uid}-title`}
        icon={Repeat}
        tone="violet"
        onClose={onClose}
        closeLabel={te('form.cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <Field label={t('form.name')} htmlFor={`${uid}-name`}>
            <Input
              id={`${uid}-name`}
              autoFocus
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('form.namePlaceholder')}
            />
          </Field>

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
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field
              label={payment ? t('form.nextDue') : t('form.firstDue')}
              htmlFor={`${uid}-date`}
              required
              hint={t('form.dueHint')}
              error={errors.date}
            >
              <Input
                id={`${uid}-date`}
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </Field>
          </div>

          <Field
            label={te('form.category')}
            htmlFor={`${uid}-category`}
            required
            error={errors.category}
          >
            <NativeSelect
              id={`${uid}-category`}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">{te('form.categoryPlaceholder')}</option>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={te('form.paymentMethod')} htmlFor={`${uid}-method`}>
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
            <Field label={t('form.remind')} htmlFor={`${uid}-remind`}>
              <NativeSelect
                id={`${uid}-remind`}
                value={remind}
                onChange={(e) => setRemind(Number(e.target.value))}
              >
                {REMIND_CHOICES.map((d) => (
                  <option key={d} value={d}>
                    {t(`form.remind${d}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={te('form.counterparty')} htmlFor={`${uid}-who`}>
              <Input
                id={`${uid}-who`}
                maxLength={200}
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder={te('form.counterpartyPlaceholder')}
              />
            </Field>
            {branches.length > 1 && (
              <Field label={te('form.branch')} htmlFor={`${uid}-branch`}>
                <NativeSelect
                  id={`${uid}-branch`}
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                >
                  <option value="">{te('wholeOrg')}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
          </div>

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
          {te('form.save')}
        </button>
      </ModalFooter>
    </Modal>
  )
}
