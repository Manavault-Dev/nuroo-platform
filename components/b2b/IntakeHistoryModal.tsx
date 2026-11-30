'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { Loader2, X } from 'lucide-react'
import { apiClient, type IntakeHistoryEntry } from '@/lib/b2b/api'
import { INTAKE_FIELDS, INTAKE_OPTION_KEYS } from '@/lib/b2b/intakeForm'

interface Props {
  orgId: string
  childId: string
  onClose: () => void
}

/** Who changed which answers in the child's questionnaire, and where the information came from. */
export function IntakeHistoryModal({ orgId, childId, onClose }: Props) {
  const ti = useTranslations('b2b.pages.childDetail.intake')
  const te = useTranslations('b2b.pages.childDetail.intakeEditor')
  const locale = useLocale()
  const [entries, setEntries] = useState<IntakeHistoryEntry[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiClient
      .getChildIntakeHistory(orgId, childId)
      .then((list) => !cancelled && setEntries(list))
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [orgId, childId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const labelOf = (key: string) => {
    const field = INTAKE_FIELDS.find((f) => f.key === key)
    return field ? ti(field.label) : key
  }

  const show = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return '—'
    if (typeof value === 'boolean') return value ? ti('options.yes') : ti('options.no')
    if (Array.isArray(value)) return value.map(show).join(', ')
    const text = String(value)
    return INTAKE_OPTION_KEYS.has(text) ? ti(`options.${text}`) : text
  }

  const when = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(locale, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(iso))
      : ''

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="intake-history-title"
        className="relative flex max-h-[88vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:max-w-xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between px-6 pb-3 pt-5">
          <h2 id="intake-history-title" className="text-lg font-bold text-gray-900">
            {te('historyTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={te('close')}
            className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          {failed ? (
            <p role="alert" className="py-8 text-center text-sm text-rose-600">
              {te('historyFailed')}
            </p>
          ) : entries === null ? (
            <div className="flex justify-center py-10" aria-busy="true">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
            </div>
          ) : entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">{te('historyEmpty')}</p>
          ) : (
            <ol className="space-y-4">
              {entries.map((entry) => (
                <li key={entry.id} className="rounded-2xl border border-gray-100 p-4">
                  <p className="text-sm font-semibold text-gray-900">
                    {entry.byName || te('someone')}
                    <span className="ml-2 text-xs font-medium text-gray-400">
                      {entry.byRole === 'org_admin' ? te('roleAdmin') : te('roleSpecialist')}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    {when(entry.at)}
                    {entry.infoSource ? ` · ${te(`sources.${entry.infoSource}`)}` : ''}
                  </p>
                  {entry.sourceNote && (
                    <p className="mt-1 text-xs italic text-gray-500">«{entry.sourceNote}»</p>
                  )}
                  {entry.completed && (
                    <p className="mt-2 text-xs font-semibold text-emerald-700">
                      {te('markedCompleted')}
                    </p>
                  )}
                  <ul className="mt-2 space-y-1.5">
                    {Object.entries(entry.changes).map(([key, change]) => (
                      <li key={key} className="text-sm text-gray-700">
                        <span className="font-medium">{labelOf(key)}: </span>
                        <span className="text-gray-400 line-through">{show(change.from)}</span>
                        {' → '}
                        <span>{show(change.to)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
