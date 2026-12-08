'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  Award,
  BookHeart,
  ClipboardCheck,
  Eye,
  Pencil,
  Plus,
  Stethoscope,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { buttonClass } from '@/components/ui/Button'
import { apiClient, type Diagnostic, type JournalEntry, type JournalType } from '@/lib/b2b/api'
import { DIAGNOSTIC_DOMAINS, JOURNAL_TYPES, diagnosticChanges } from '@/lib/b2b/childProfile'
import { DiagnosticModal } from './DiagnosticModal'
import { JournalModal } from './JournalModal'

const TYPE_STYLE: Record<JournalType, string> = {
  achievement: 'bg-emerald-100 text-emerald-800',
  event: 'bg-sky-100 text-sky-800',
}

/**
 * How the child is developing: the diagnostics specialists make, and a journal of successes and
 * events. Anyone may add; the author, or an administrator, changes or removes an entry.
 */
export function DevelopmentTab({
  orgId,
  childId,
  isAdmin,
  currentUid,
  program,
}: {
  orgId: string
  childId: string
  isAdmin: boolean
  /** who is looking: the author of an entry may change it */
  currentUid: string
  /** the classes of the child's programme, offered as the specialist's field */
  program: string[]
}) {
  const tc = useTranslations('b2b.pages.childProfile')
  const td = useTranslations('b2b.pages.childProfile.development.diagnostics')
  const tj = useTranslations('b2b.pages.childProfile.development.journal')
  const locale = useLocale()
  const { confirm, alert } = useAlert()
  const today = new Date().toISOString().slice(0, 10)

  const [diagnostics, setDiagnostics] = useState<Diagnostic[] | null>(null)
  const [journal, setJournal] = useState<JournalEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState<JournalType | 'all'>('all')
  const [diagnosticModal, setDiagnosticModal] = useState<Diagnostic | 'new' | null>(null)
  const [journalModal, setJournalModal] = useState<JournalEntry | 'new' | null>(null)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const [d, j] = await Promise.all([
        apiClient.getChildDiagnostics(orgId, childId),
        apiClient.getChildJournal(orgId, childId),
      ])
      setDiagnostics(d)
      setJournal(j)
    } catch {
      setFailed(true)
    }
  }, [orgId, childId])

  useEffect(() => {
    void load()
  }, [load])

  const day = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

  const shown = useMemo(
    () => (journal ?? []).filter((e) => filter === 'all' || e.type === filter),
    [journal, filter]
  )
  const canChange = (authorId: string) => isAdmin || authorId === currentUid

  const removeDiagnostic = async (d: Diagnostic) => {
    const ok = await confirm(td('deleteConfirm', { date: day(d.date) }), {
      title: td('deleteTitle'),
      confirmLabel: tc('delete'),
    })
    if (!ok) return
    try {
      await apiClient.deleteChildDiagnostic(orgId, childId, d.id)
      void load()
    } catch {
      alert(td('deleteFailed'), { type: 'error' })
    }
  }

  const removeEntry = async (e: JournalEntry) => {
    const ok = await confirm(tj('deleteConfirm', { title: e.title }), {
      title: tj('deleteTitle'),
      confirmLabel: tc('delete'),
    })
    if (!ok) return
    try {
      await apiClient.deleteJournalEntry(orgId, childId, e.id)
      void load()
    } catch {
      alert(tj('deleteFailed'), { type: 'error' })
    }
  }

  if (failed) {
    return (
      <p className="text-sm text-red-700">
        {tc('failed')}{' '}
        <button type="button" onClick={() => void load()} className="font-semibold underline">
          {tc('retry')}
        </button>
      </p>
    )
  }
  if (!diagnostics || !journal) return <PageSpinner />

  const card = 'rounded-3xl border border-gray-100 bg-white p-5 shadow-sm'
  // a finger needs a bigger target than a mouse
  const iconButton = 'rounded-lg p-2.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 sm:p-1.5'
  const suggestions = [...new Set([...program, ...diagnostics.map((d) => d.area)])]

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      {/* diagnostics */}
      <section className={card}>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <Stethoscope className="h-5 w-5 text-violet-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-gray-900">{td('title')}</h2>
          <button
            type="button"
            onClick={() => setDiagnosticModal('new')}
            className={`${buttonClass('primary')} ml-auto`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {td('add')}
          </button>
        </div>
        <p className="mb-4 text-sm text-gray-500">{td('subtitle')}</p>

        {diagnostics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 px-4 py-10 text-center">
            <ClipboardCheck className="mx-auto mb-2 h-8 w-8 text-gray-300" aria-hidden="true" />
            <p className="text-sm font-semibold text-gray-700">{td('empty')}</p>
            <p className="mt-1 text-sm text-gray-400">{td('emptyHint')}</p>
          </div>
        ) : (
          <ul className="space-y-4">
            {diagnostics.map((d) => {
              const changes = diagnosticChanges(diagnostics, d)
              return (
                <li key={d.id} className="rounded-2xl border border-gray-100 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-800">
                      {d.area}
                    </span>
                    <span className="text-sm font-semibold text-gray-900">{day(d.date)}</span>
                    {d.visibleToParent && (
                      <Eye className="h-4 w-4 text-gray-400" aria-label={td('visibleToParent')} />
                    )}
                    {canChange(d.authorId) && (
                      <span className="ml-auto flex">
                        <button
                          type="button"
                          onClick={() => setDiagnosticModal(d)}
                          aria-label={tc('edit')}
                          title={tc('edit')}
                          className={iconButton}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeDiagnostic(d)}
                          aria-label={tc('delete')}
                          title={tc('delete')}
                          className={iconButton}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </span>
                    )}
                  </div>

                  {DIAGNOSTIC_DOMAINS.some((k) => d.scores[k] !== undefined) && (
                    <ul className="mt-3 space-y-1.5">
                      {DIAGNOSTIC_DOMAINS.filter((k) => d.scores[k] !== undefined).map((k) => {
                        const score = d.scores[k] as number
                        const change = changes[k]
                        return (
                          <li key={k} className="flex items-center gap-2 text-sm sm:gap-3">
                            <span className="w-28 shrink-0 leading-tight text-gray-600 sm:w-36">
                              {td(`domains.${k}`)}
                            </span>
                            <span
                              className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"
                              role="img"
                              aria-label={`${score} / 5`}
                            >
                              <span
                                className="block h-full rounded-full bg-violet-500"
                                style={{ width: `${score * 20}%` }}
                              />
                            </span>
                            <span className="w-6 text-right font-bold tabular-nums text-gray-900">
                              {score}
                            </span>
                            <span
                              className={`flex w-10 items-center justify-end gap-0.5 text-xs font-semibold tabular-nums ${
                                change === undefined || change === 0
                                  ? 'text-gray-300'
                                  : change > 0
                                    ? 'text-emerald-600'
                                    : 'text-rose-600'
                              }`}
                              title={
                                change === undefined
                                  ? undefined
                                  : td('change', { delta: change > 0 ? `+${change}` : `${change}` })
                              }
                            >
                              {change !== undefined && change > 0 && (
                                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {change !== undefined && change < 0 && (
                                <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {change === undefined ? '' : change > 0 ? `+${change}` : change}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  )}

                  {d.conclusion && (
                    <p className="mt-3 whitespace-pre-line text-sm text-gray-800">
                      <span className="font-semibold">{td('conclusion')}: </span>
                      {d.conclusion}
                    </p>
                  )}
                  {d.recommendations && (
                    <p className="mt-2 whitespace-pre-line text-sm text-gray-800">
                      <span className="font-semibold">{td('recommendations')}: </span>
                      {d.recommendations}
                    </p>
                  )}
                  <p className="mt-3 text-xs text-gray-400">{td('by', { name: d.authorName })}</p>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* successes and events */}
      <section className={card}>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <Award className="h-5 w-5 text-amber-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-gray-900">{tj('title')}</h2>
          <button
            type="button"
            onClick={() => setJournalModal('new')}
            className={`${buttonClass('primary')} ml-auto`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {tj('add')}
          </button>
        </div>
        <p className="mb-3 text-sm text-gray-500">{tj('subtitle')}</p>

        <div className="mb-4 flex flex-wrap gap-2">
          {(['all', ...JOURNAL_TYPES] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`min-h-[36px] rounded-full px-3.5 text-sm font-semibold transition-colors ${
                filter === f
                  ? 'bg-gray-900 text-white'
                  : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50'
              }`}
            >
              {tj(`filter.${f}`)}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 px-4 py-10 text-center">
            <BookHeart className="mx-auto mb-2 h-8 w-8 text-gray-300" aria-hidden="true" />
            <p className="text-sm font-semibold text-gray-700">{tj('empty')}</p>
            <p className="mt-1 text-sm text-gray-400">{tj('emptyHint')}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {shown.map((e) => (
              <li key={e.id} className="rounded-2xl border border-gray-100 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${TYPE_STYLE[e.type]}`}
                  >
                    {e.type === 'event' && e.kind ? tj(`kinds.${e.kind}`) : tj(`filter.${e.type}`)}
                  </span>
                  <span className="text-sm text-gray-500">{day(e.date)}</span>
                  {e.visibleToParent && (
                    <Eye className="h-4 w-4 text-gray-400" aria-label={tj('visibleToParent')} />
                  )}
                  {canChange(e.authorId) && (
                    <span className="ml-auto flex">
                      <button
                        type="button"
                        onClick={() => setJournalModal(e)}
                        aria-label={tc('edit')}
                        title={tc('edit')}
                        className={iconButton}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeEntry(e)}
                        aria-label={tc('delete')}
                        title={tc('delete')}
                        className={iconButton}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </span>
                  )}
                </div>
                <p className="mt-2 text-[15px] font-semibold text-gray-900">{e.title}</p>
                {e.text && (
                  <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{e.text}</p>
                )}
                <p className="mt-2 text-xs text-gray-400">{tj('by', { name: e.authorName })}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {diagnosticModal && (
        <DiagnosticModal
          orgId={orgId}
          childId={childId}
          diagnostic={diagnosticModal === 'new' ? undefined : diagnosticModal}
          suggestions={suggestions}
          today={today}
          onClose={() => setDiagnosticModal(null)}
          onDone={() => void load()}
        />
      )}
      {journalModal && (
        <JournalModal
          orgId={orgId}
          childId={childId}
          entry={journalModal === 'new' ? undefined : journalModal}
          today={today}
          onClose={() => setJournalModal(null)}
          onDone={() => void load()}
        />
      )}
    </div>
  )
}
