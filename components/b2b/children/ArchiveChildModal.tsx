'use client'

import { useId, useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Archive } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { apiClient, type ArchiveReason } from '@/lib/b2b/api'
import { formatMoney, todayDay } from '@/lib/b2b/expenseForm'

const REASONS: ArchiveReason[] = ['graduated', 'stopped', 'transferred', 'other']

interface Props {
  orgId: string
  child: { id: string; name: string }
  onClose: () => void
  /** the child is in the archive; `debt` is what it still owes */
  onArchived: (result: { debt: number; canceledCharges: number }) => void
}

/**
 * Puts a child away: off the roster, the groups and the billing, with the reason and the last
 * day kept. Nothing is deleted and the child comes back from the archive with one click.
 */
export function ArchiveChildModal({ orgId, child, onClose, onArchived }: Props) {
  const t = useTranslations('b2b.pages.children.archive')
  const uid = useId()
  const today = todayDay()
  const [reason, setReason] = useState<ArchiveReason>('stopped')
  const [leftOn, setLeftOn] = useState(today)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFailure(null)
    if (!leftOn) return setFailure(t('leftOnRequired'))
    if (leftOn > today) return setFailure(t('leftOnFuture'))
    setSaving(true)
    try {
      const result = await apiClient.archiveChild(orgId, child.id, {
        reason,
        leftOn,
        note: note.trim() || null,
      })
      onArchived({ debt: result.debt, canceledCharges: result.canceledCharges })
    } catch (err) {
      setFailure(err instanceof Error ? err.message : t('failed'))
      setSaving(false)
    }
  }

  return (
    <Modal size="md" labelledBy={`${uid}-title`} onClose={saving ? undefined : onClose}>
      <form onSubmit={submit} className="contents">
        <ModalHeader
          title={t('title')}
          titleId={`${uid}-title`}
          subtitle={child.name}
          icon={Archive}
          tone="amber"
          onClose={onClose}
          closeLabel={t('cancel')}
          disabled={saving}
        />
        <ModalBody>
          <div className="space-y-4">
            <p className="text-sm text-gray-600">{t('explain')}</p>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-gray-700">{t('reason')}</legend>
              <div role="radiogroup" className="grid grid-cols-2 gap-2">
                {REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={reason === r}
                    onClick={() => setReason(r)}
                    className={`min-h-[44px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                      reason === r
                        ? 'border-amber-500 bg-amber-50 text-amber-900'
                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {t(`reasons.${r}`)}
                  </button>
                ))}
              </div>
            </fieldset>
            <Field label={t('leftOn')} htmlFor={`${uid}-left`} required hint={t('leftOnHint')}>
              <Input
                id={`${uid}-left`}
                type="date"
                value={leftOn}
                max={today}
                onChange={(e) => setLeftOn(e.target.value)}
              />
            </Field>
            <Field label={t('note')} htmlFor={`${uid}-note`} hint={t('noteHint')}>
              <Textarea
                id={`${uid}-note`}
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            {failure && (
              <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                {failure}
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

/** The line shown once the child is in the archive: says what happened to the money. */
export function archivedMessage(
  t: ReturnType<typeof useTranslations>,
  name: string,
  result: { debt: number; canceledCharges: number },
  locale: string
): string {
  return [
    t('done', { name }),
    result.canceledCharges > 0 ? t('doneCanceled', { count: result.canceledCharges }) : '',
    result.debt > 0 ? t('doneDebt', { amount: formatMoney(result.debt, locale) }) : '',
  ]
    .filter(Boolean)
    .join(' ')
}
