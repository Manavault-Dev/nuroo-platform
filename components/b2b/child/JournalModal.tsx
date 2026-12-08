'use client'

import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, BookHeart } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/Field'
import {
  apiClient,
  type EventKind,
  type JournalEntry,
  type JournalInput,
  type JournalType,
} from '@/lib/b2b/api'
import { EVENT_KINDS, JOURNAL_TYPES } from '@/lib/b2b/childProfile'

interface Props {
  orgId: string
  childId: string
  entry?: JournalEntry
  today: string
  onClose: () => void
  onDone: () => void
}

/** A success of the child, or an event worth keeping. */
export function JournalModal({ orgId, childId, entry, today, onClose, onDone }: Props) {
  const t = useTranslations('b2b.pages.childProfile')
  const tj = useTranslations('b2b.pages.childProfile.development.journal')
  const uid = useId()
  const [type, setType] = useState<JournalType>(entry?.type ?? 'achievement')
  const [kind, setKind] = useState<EventKind>(entry?.kind ?? 'other')
  const [date, setDate] = useState(entry?.date ?? today)
  const [title, setTitle] = useState(entry?.title ?? '')
  const [text, setText] = useState(entry?.text ?? '')
  const [visible, setVisible] = useState(entry?.visibleToParent ?? false)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setFailure(null)
    if (!title.trim() || !date) return setFailure(tj('failed'))
    const input: JournalInput = {
      type,
      date,
      title: title.trim(),
      text: text.trim() || null,
      kind: type === 'event' ? kind : null,
      visibleToParent: visible,
    }
    setSaving(true)
    try {
      if (entry) await apiClient.updateJournalEntry(orgId, childId, entry.id, input)
      else await apiClient.addJournalEntry(orgId, childId, input)
      onDone()
      onClose()
    } catch {
      setFailure(tj('failed'))
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="md" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={entry ? tj('edit') : tj('add')}
        titleId={`${uid}-title`}
        icon={BookHeart}
        tone="amber"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-4">
          <div role="radiogroup" aria-label={tj('type')} className="grid grid-cols-3 gap-2">
            {JOURNAL_TYPES.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={type === v}
                onClick={() => setType(v)}
                className={`min-h-[44px] rounded-xl border px-2 text-sm font-semibold transition-colors ${
                  type === v
                    ? 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {tj(`filter.${v}`)}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tj('date')} htmlFor={`${uid}-date`} required>
              <Input
                id={`${uid}-date`}
                type="date"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            {type === 'event' && (
              <Field label={tj('kind')} htmlFor={`${uid}-kind`}>
                <NativeSelect
                  id={`${uid}-kind`}
                  value={kind}
                  onChange={(e) => setKind(e.target.value as EventKind)}
                >
                  {EVENT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {tj(`kinds.${k}`)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
          </div>

          <Field label={tj('titleLabel')} htmlFor={`${uid}-what`} required>
            <Input
              id={`${uid}-what`}
              autoFocus
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tj('titlePlaceholder')}
            />
          </Field>
          <Field label={tj('text')} htmlFor={`${uid}-text`}>
            <Textarea
              id={`${uid}-text`}
              rows={3}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
              className="h-5 w-5 rounded border-gray-300 text-primary-600"
            />
            {tj('visibleToParent')}
          </label>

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
