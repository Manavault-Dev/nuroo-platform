'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { Check, ChevronDown, Info, Loader2, X } from 'lucide-react'
import { apiClient, ApiError, type ChildIntakeForm } from '@/lib/b2b/api'
import {
  INFO_SOURCES,
  INTAKE_SECTIONS,
  changeCount,
  draftFrom,
  overLimit,
  patchFrom,
  type Draft,
  type InfoSource,
  type IntakeField,
} from '@/lib/b2b/intakeForm'

interface Props {
  orgId: string
  childId: string
  /** what the questionnaire holds now; null when nobody has started it */
  initial: ChildIntakeForm | null
  onClose: () => void
  /** the questionnaire as saved */
  onSaved: (intake: ChildIntakeForm | null) => void
}

const inputClass =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20'

/**
 * Lets a specialist fill in or correct the child's questionnaire from what the parent told
 * them, for the parents who cannot do it themselves. The parent sees the answers in their own
 * questionnaire. Only the answers that were touched are sent, and every change is kept.
 */
export function IntakeEditor({ orgId, childId, initial, onClose, onSaved }: Props) {
  const t = useTranslations('b2b.pages.childDetail')
  const ti = useTranslations('b2b.pages.childDetail.intake')
  const te = useTranslations('b2b.pages.childDetail.intakeEditor')

  const [saved, setSaved] = useState<ChildIntakeForm | null>(initial)
  const [draft, setDraft] = useState<Draft>(() => draftFrom(initial))
  const [infoSource, setInfoSource] = useState<InfoSource>('parent_words')
  const [sourceNote, setSourceNote] = useState('')
  const [open, setOpen] = useState<Set<string>>(() => new Set([INTAKE_SECTIONS[0].id]))
  const [saving, setSaving] = useState<'draft' | 'done' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const changes = useMemo(() => changeCount(saved, draft), [saved, draft])
  const tooLong = useMemo(() => new Set(overLimit(draft)), [draft])
  const alreadyDone = !!saved?.filledAt

  const requestClose = () => {
    if (saving) return
    if (changes > 0 && !window.confirm(te('discard'))) return
    onClose()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && requestClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // requestClose reads the latest state through the closure on each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changes, saving])

  const set = (key: IntakeField['key'], value: Draft[IntakeField['key']]) =>
    setDraft((d) => ({ ...d, [key]: value }))

  const optionWord = (field: IntakeField, option: string) =>
    field.optionsFrom === 'relationship'
      ? t(`relationship${option[0].toUpperCase()}${option.slice(1)}`)
      : ti(`options.${option}`)

  const save = async (complete: boolean) => {
    setSaving(complete ? 'done' : 'draft')
    setError(null)
    try {
      const patch = patchFrom(saved, draft)
      await apiClient.saveChildIntake(orgId, childId, {
        ...patch,
        infoSource,
        ...(sourceNote.trim() ? { sourceNote: sourceNote.trim() } : {}),
        ...(complete ? { submitted: true } : {}),
      } as Partial<ChildIntakeForm>)
      const fresh = await apiClient.getChildIntake(orgId, childId)
      setSaved(fresh)
      setDraft(draftFrom(fresh))
      onSaved(fresh)
      if (complete) onClose()
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? te('notYourChild')
          : err instanceof ApiError && err.status === 400
            ? te('invalid')
            : te('saveFailed')
      )
    } finally {
      setSaving(null)
    }
  }

  const renderField = (field: IntakeField) => {
    const id = `intake-${field.key}`
    const value = draft[field.key]
    const label = ti(field.label)
    const wrong = tooLong.has(field.key)

    switch (field.kind) {
      case 'text':
        return (
          <input
            id={id}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => set(field.key, e.target.value)}
            aria-invalid={wrong}
            className={`${inputClass} ${wrong ? 'border-rose-400' : ''}`}
          />
        )
      case 'longtext':
        return (
          <textarea
            id={id}
            rows={4}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => set(field.key, e.target.value)}
            aria-invalid={wrong}
            className={`${inputClass} resize-y ${wrong ? 'border-rose-400' : ''}`}
          />
        )
      case 'int':
        return (
          <input
            id={id}
            inputMode="numeric"
            value={value === undefined || value === null ? '' : String(value)}
            onChange={(e) => set(field.key, e.target.value.replace(/[^\d]/g, ''))}
            className={inputClass}
          />
        )
      case 'bool':
        return (
          <div role="group" aria-label={label} className="flex gap-2">
            {([true, false] as const).map((answer) => (
              <button
                key={String(answer)}
                type="button"
                aria-pressed={value === answer}
                // pressing the chosen answer again takes it back, unless it was already saved
                onClick={() => set(field.key, value === answer ? undefined : answer)}
                className={`min-h-[40px] flex-1 rounded-xl border px-4 text-sm font-semibold transition-colors ${
                  value === answer
                    ? 'border-primary-600 bg-primary-600 text-white'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {answer ? ti('options.yes') : ti('options.no')}
              </button>
            ))}
          </div>
        )
      case 'enum':
        return (
          <select
            id={id}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => set(field.key, e.target.value)}
            className={inputClass}
          >
            <option value="">{te('notSpecified')}</option>
            {field.options?.map((o) => (
              <option key={o} value={o}>
                {optionWord(field, o)}
              </option>
            ))}
          </select>
        )
      case 'multi': {
        const chosen = Array.isArray(value) ? value : []
        return (
          <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {field.options?.map((o) => {
              const on = chosen.includes(o)
              return (
                <button
                  key={o}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set(field.key, on ? chosen.filter((c) => c !== o) : [...chosen, o])
                  }
                  className={`min-h-[36px] rounded-full px-3.5 text-sm font-medium transition-colors ${
                    on
                      ? 'bg-primary-600 text-white'
                      : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {optionWord(field, o)}
                </button>
              )
            })}
          </div>
        )
      }
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={requestClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="intake-editor-title"
        className="relative flex max-h-[94vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:max-w-3xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 px-6 pb-2 pt-5">
          <div>
            <h2 id="intake-editor-title" className="text-lg font-bold text-gray-900">
              {initial ? te('titleEdit') : te('titleFill')}
            </h2>
            <p className="mt-0.5 text-sm text-gray-500">{te('hint')}</p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={te('close')}
            className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 pb-4 pt-2">
          <div className="space-y-3 rounded-2xl bg-primary-50/60 p-4">
            <div className="flex gap-2 text-xs text-primary-800">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{te('parentSees')}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="intake-source"
                  className="mb-1 block text-xs font-semibold text-gray-700"
                >
                  {te('sourceLabel')}
                </label>
                <select
                  id="intake-source"
                  value={infoSource}
                  onChange={(e) => setInfoSource(e.target.value as InfoSource)}
                  className={inputClass}
                >
                  {INFO_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {te(`sources.${s}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="intake-note"
                  className="mb-1 block text-xs font-semibold text-gray-700"
                >
                  {te('noteLabel')}
                </label>
                <input
                  id="intake-note"
                  value={sourceNote}
                  maxLength={300}
                  onChange={(e) => setSourceNote(e.target.value)}
                  placeholder={te('notePlaceholder')}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {INTAKE_SECTIONS.map((section) => {
            const isOpen = open.has(section.id)
            return (
              <section key={section.id} className="rounded-2xl border border-gray-100 bg-white">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpen((o) => {
                      const next = new Set(o)
                      if (next.has(section.id)) next.delete(section.id)
                      else next.add(section.id)
                      return next
                    })
                  }
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                >
                  <span className="text-sm font-bold text-gray-900">{ti(section.title)}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="space-y-4 border-t border-gray-100 px-4 py-4">
                    {section.fields.map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`intake-${field.key}`}
                          className="mb-1.5 block text-xs font-semibold text-gray-600"
                        >
                          {ti(field.label)}
                        </label>
                        {renderField(field)}
                        {tooLong.has(field.key) && (
                          <p role="alert" className="mt-1 text-xs text-rose-600">
                            {te('tooLong', { max: field.maxLength ?? 0 })}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>

        <div className="space-y-2 border-t border-gray-100 px-6 py-4">
          {error && (
            <p role="alert" className="text-sm text-rose-600">
              {error}
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-400">
              {changes > 0 ? te('changesCount', { count: changes }) : te('noChanges')}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => void save(false)}
                disabled={saving !== null || changes === 0 || tooLong.size > 0}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white px-5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {saving === 'draft' && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {te('save')}
              </button>
              {!alreadyDone && (
                <button
                  type="button"
                  onClick={() => void save(true)}
                  disabled={saving !== null || tooLong.size > 0}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-primary-600 px-5 text-sm font-semibold text-white shadow-md shadow-primary-600/20 hover:bg-primary-700 disabled:opacity-50"
                >
                  {saving === 'done' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  )}
                  {te('saveAndComplete')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
