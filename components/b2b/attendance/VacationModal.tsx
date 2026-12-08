'use client'

import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, Plane } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { apiClient, type AttendanceChild, type VacationReason } from '@/lib/b2b/api'

const REASONS: VacationReason[] = ['vacation', 'sick', 'freeze']

interface Props {
  orgId: string
  child: AttendanceChild
  /** the day on screen: where the vacation starts unless it is already under way */
  day: string
  onClose: () => void
  onDone: () => void
}

/**
 * A child is away: on holiday, ill, or a frozen subscription (the reason is only a label). Days of it show as "vacation", not as
 * absent, and a month that is away from first to last day is not charged.
 */
export function VacationModal({ orgId, child, day, onClose, onDone }: Props) {
  const t = useTranslations('b2b.pages.attendance.vacation')
  const tr = useTranslations('b2b.pages.attendance')
  const { alert } = useAlert()
  const uid = useId()
  const current = child.vacation
  const [reason, setReason] = useState<VacationReason>(current?.reason ?? 'vacation')
  const [from, setFrom] = useState(current?.from ?? day)
  const [open, setOpen] = useState(current ? current.to === null : false)
  // an illness ends: only a holiday or a frozen subscription may have no last day
  const mayBeOpen = reason !== 'sick'
  const noEnd = open && mayBeOpen
  const [to, setTo] = useState(current?.to ?? '')
  const [note, setNote] = useState('')
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setFailure(null)
    if (!from) return setFailure(t('fromRequired'))
    if (!noEnd && !to) return setFailure(t(reason === 'sick' ? 'toRequiredSick' : 'toRequired'))
    if (!noEnd && to < from) return setFailure(t('toBeforeFrom'))
    setSaving(true)
    try {
      const result = await apiClient.setChildVacation(orgId, child.childId, {
        from,
        to: noEnd ? null : to,
        reason,
        note: note.trim() || null,
      })
      onDone()
      onClose()
      if (result.zeroed > 0 || result.kept > 0) {
        alert(
          [
            result.zeroed > 0 ? t('zeroed', { count: result.zeroed }) : '',
            result.kept > 0 ? t('kept', { count: result.kept }) : '',
          ]
            .filter(Boolean)
            .join(' '),
          { type: 'info' }
        )
      }
    } catch {
      setFailure(t('failed'))
      setSaving(false)
    }
  }

  const back = async () => {
    setSaving(true)
    try {
      await apiClient.clearChildVacation(orgId, child.childId)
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
        title={t('title')}
        titleId={`${uid}-title`}
        subtitle={child.name}
        icon={Plane}
        tone="sky"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <div role="radiogroup" aria-label={t('reason')} className="grid grid-cols-3 gap-2">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={reason === r}
                onClick={() => setReason(r)}
                className={`min-h-[44px] rounded-xl border px-2 text-sm font-semibold transition-colors ${
                  reason === r
                    ? 'border-sky-500 bg-sky-50 text-sky-800'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {tr(`status.reason.${r}`)}
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('from')} htmlFor={`${uid}-from`} required>
              <Input
                id={`${uid}-from`}
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field label={t('to')} htmlFor={`${uid}-to`}>
              <Input
                id={`${uid}-to`}
                type="date"
                value={to}
                min={from}
                disabled={noEnd}
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
          </div>
          {mayBeOpen && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={open}
                onChange={(e) => setOpen(e.target.checked)}
                className="h-5 w-5 rounded border-gray-300 text-primary-600"
              />
              {t('noEnd')}
            </label>
          )}
          <Field label={t('note')} htmlFor={`${uid}-note`}>
            <Input
              id={`${uid}-note`}
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('notePlaceholder')}
            />
          </Field>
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
        {current ? (
          <button
            type="button"
            onClick={() => void back()}
            disabled={saving}
            className={buttonClass('secondary', true)}
          >
            {t('back')}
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
          onClick={() => void save()}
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
