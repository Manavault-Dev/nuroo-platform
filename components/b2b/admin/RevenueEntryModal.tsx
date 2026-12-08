'use client'

import { useId, useMemo, useState } from 'react'
import { Wallet } from 'lucide-react'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/Field'
import { amountToInput, parseAmountInput, todayDay } from '@/lib/b2b/expenseForm'
import { catalogFetch } from '@/components/b2b/admin/catalogApi'
import {
  CURRENCIES,
  MANUAL_METHODS,
  METHOD_LABEL,
  type Currency,
  type OrgOption,
  type RevenueEntry,
  type RevenueInput,
  type RevenueMethod,
} from '@/components/b2b/admin/metricsTypes'

const OTHER = '__other__'
const MONTH_CHOICES = [1, 2, 3, 6, 12]

type Errors = Partial<Record<'payer' | 'amount' | 'date' | 'period', string>>

/**
 * Writes down money received outside Finik — cash, a bank transfer — or corrects such an
 * entry. The months it pays for drive MRR: a year paid at once counts a twelfth each month.
 */
export function RevenueEntryModal({
  entry,
  orgs,
  onClose,
  onSaved,
}: {
  /** null: a new entry */
  entry: RevenueEntry | null
  orgs: OrgOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const id = useId()
  const knownOrg = entry?.orgId && orgs.some((o) => o.id === entry.orgId)
  const [orgId, setOrgId] = useState(entry ? (knownOrg ? (entry.orgId as string) : OTHER) : '')
  const [payer, setPayer] = useState(entry && !knownOrg ? entry.orgName : '')
  const [amount, setAmount] = useState(entry ? amountToInput(entry.amount) : '')
  const [currency, setCurrency] = useState<Currency>(entry?.currency ?? 'KGS')
  const [receivedOn, setReceivedOn] = useState(entry?.receivedOn ?? todayDay())
  const [periodStart, setPeriodStart] = useState(entry?.periodStart ?? todayDay().slice(0, 7))
  const [months, setMonths] = useState(entry?.months ?? 1)
  const [method, setMethod] = useState<RevenueMethod>(entry?.method ?? 'bank_transfer')
  const [note, setNote] = useState(entry?.note ?? '')
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)

  const monthChoices = useMemo(
    () =>
      MONTH_CHOICES.includes(months)
        ? MONTH_CHOICES
        : [...MONTH_CHOICES, months].sort((a, b) => a - b),
    [months]
  )
  const parsedAmount = parseAmountInput(amount)
  const perMonth =
    parsedAmount && months > 1 ? Math.round((parsedAmount / months) * 100) / 100 : null

  const save = async () => {
    const next: Errors = {}
    if (!orgId || (orgId === OTHER && !payer.trim()))
      next.payer = 'Выберите организацию или впишите, кто заплатил'
    if (!parsedAmount) next.amount = 'Сумма больше нуля, не больше двух знаков после запятой'
    if (!receivedOn || receivedOn > todayDay()) next.date = 'Дата не может быть в будущем'
    if (!/^\d{4}-\d{2}$/.test(periodStart)) next.period = 'Выберите месяц'
    setErrors(next)
    if (Object.keys(next).length > 0 || !parsedAmount) return

    const body: RevenueInput = {
      orgId: orgId === OTHER ? null : orgId,
      orgName: orgId === OTHER ? payer.trim() : '',
      amount: parsedAmount,
      currency,
      receivedOn,
      periodStart,
      months,
      method,
      note: note.trim(),
    }
    setSaving(true)
    setFailed(null)
    try {
      await catalogFetch(entry ? `/admin/revenue/${entry.id}` : '/admin/revenue', {
        method: entry ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      })
      onSaved()
      onClose()
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'Не удалось сохранить')
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} labelledBy={`${id}-title`}>
      <ModalHeader
        title={entry ? 'Поступление' : 'Записать поступление'}
        titleId={`${id}-title`}
        subtitle="Наличные, перевод на счёт и другие оплаты не через Finik"
        icon={Wallet}
        onClose={onClose}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <Field label="Кто заплатил" htmlFor={`${id}-org`} required error={errors.payer}>
            <NativeSelect
              id={`${id}-org`}
              value={orgId}
              onChange={(e) => {
                setOrgId(e.target.value)
                setErrors((prev) => ({ ...prev, payer: undefined }))
              }}
            >
              <option value="">Выберите организацию</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
              <option value={OTHER}>Другой плательщик…</option>
            </NativeSelect>
          </Field>
          {orgId === OTHER && (
            <Field label="Название плательщика" htmlFor={`${id}-payer`} required>
              <Input
                id={`${id}-payer`}
                value={payer}
                maxLength={200}
                onChange={(e) => {
                  setPayer(e.target.value)
                  setErrors((prev) => ({ ...prev, payer: undefined }))
                }}
                placeholder="Например, грант или частный клиент"
              />
            </Field>
          )}

          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field label="Сумма" htmlFor={`${id}-amount`} required error={errors.amount}>
              <Input
                id={`${id}-amount`}
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value)
                  setErrors((prev) => ({ ...prev, amount: undefined }))
                }}
                placeholder="0"
              />
            </Field>
            <Field label="Валюта" htmlFor={`${id}-currency`}>
              <NativeSelect
                id={`${id}-currency`}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Дата поступления" htmlFor={`${id}-date`} required error={errors.date}>
              <Input
                id={`${id}-date`}
                type="date"
                value={receivedOn}
                max={todayDay()}
                onChange={(e) => setReceivedOn(e.target.value)}
              />
            </Field>
            <Field label="Способ" htmlFor={`${id}-method`}>
              <NativeSelect
                id={`${id}-method`}
                value={method}
                onChange={(e) => setMethod(e.target.value as RevenueMethod)}
              >
                {MANUAL_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Оплачено с месяца" htmlFor={`${id}-period`} error={errors.period}>
              <Input
                id={`${id}-period`}
                type="month"
                // Safari on a Mac shows a plain text box here
                placeholder="2026-01"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
              />
            </Field>
            <Field
              label="На сколько месяцев"
              htmlFor={`${id}-months`}
              hint={
                perMonth
                  ? `${perMonth.toLocaleString('ru-RU')} ${currency} в месяц для MRR`
                  : undefined
              }
            >
              <NativeSelect
                id={`${id}-months`}
                value={months}
                onChange={(e) => setMonths(Number(e.target.value))}
              >
                {monthChoices.map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? '1 месяц' : n < 5 ? `${n} месяца` : `${n} месяцев`}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>

          <Field label="Комментарий" htmlFor={`${id}-note`}>
            <Textarea
              id={`${id}-note`}
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Номер счёта, договор, тариф"
            />
          </Field>

          {failed && (
            <p role="alert" className="text-sm text-red-700">
              {failed}
            </p>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" block onClick={onClose} disabled={saving}>
          Отмена
        </Button>
        <Button block onClick={() => void save()} loading={saving}>
          Сохранить
        </Button>
      </ModalFooter>
    </Modal>
  )
}
