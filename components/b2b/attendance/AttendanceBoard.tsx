'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { AlertCircle, ChevronLeft, ChevronRight, Users } from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { buttonClass } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/soft'
import { apiClient, type AttendanceChild, type AttendanceGroup } from '@/lib/b2b/api'
import {
  effective,
  entriesToSave,
  marksOf,
  nextMark,
  shiftDay,
  type Marks,
} from '@/lib/b2b/attendance'
import { GroupCard } from './GroupCard'
import { useAttendanceBoard } from './useAttendanceBoard'
import { VacationModal } from './VacationModal'

/**
 * The attendance of a day. Everyone starts as present: a teacher taps the few who are not there
 * and presses one button. On a wide screen every group is on the page at once; on a phone the
 * groups fold up one under another, the first one open.
 */
export function AttendanceBoard({ orgId }: { orgId: string }) {
  const t = useTranslations('b2b.pages.attendance')
  const locale = useLocale()
  const { alert } = useAlert()
  const a = useAttendanceBoard(orgId)
  const [openKey, setOpenKey] = useState<string | null | undefined>(undefined)
  const [marks, setMarks] = useState<Marks>({})
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [justSavedKey, setJustSavedKey] = useState<string | null>(null)
  const [vacationFor, setVacationFor] = useState<AttendanceChild | null>(null)

  const groups = useMemo(() => a.board?.groups ?? [], [a.board])
  // the marks of the day as the server has them, to tell what a teacher has changed since
  const server = useRef<{ day: string | null; marks: Marks }>({ day: null, marks: {} })

  useEffect(() => {
    const fresh = marksOf(groups.flatMap((g) => g.children))
    const day = a.board?.date ?? null
    const before = server.current
    server.current = { day, marks: fresh }
    setMarks((mine) => {
      // another day starts clean; the same day reloaded keeps what is not saved yet
      if (before.day !== day) return fresh
      const next: Marks = {}
      for (const id of Object.keys(fresh)) {
        next[id] = id in mine && mine[id] !== before.marks[id] ? mine[id] : fresh[id]
      }
      return next
    })
  }, [groups, a.board?.date])

  const atToday = !!a.today && a.day >= a.today
  const dayLabel = a.day
    ? new Date(`${a.day}T12:00:00`).toLocaleDateString(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    : ''

  const tap = (child: AttendanceChild) =>
    setMarks((m) => ({
      ...m,
      [child.childId]: nextMark(m[child.childId] ?? effective(child.status)),
    }))

  const save = async (group: AttendanceGroup) => {
    const entries = entriesToSave(group.children, marks)
    if (entries.length === 0) return
    setSavingKey(group.key)
    try {
      await apiClient.saveAttendanceDay(orgId, { date: a.day, entries })
      await a.reload()
      setJustSavedKey(group.key)
      setTimeout(() => setJustSavedKey((k) => (k === group.key ? null : k)), 2500)
    } catch {
      alert(t('saveFailed'), { type: 'error' })
    } finally {
      setSavingKey(null)
    }
  }

  const shownOpen = openKey === undefined ? groups[0]?.key : openKey

  return (
    <section className="w-full space-y-5">
      {/* the day */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-gray-100">
          <button
            type="button"
            onClick={() => a.day && a.setDate(shiftDay(a.day, -1))}
            aria-label={t('prevDay')}
            className="rounded-xl p-2.5 text-gray-500 hover:bg-gray-100"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="inline-block min-w-[11rem] text-center text-sm font-bold text-gray-900 first-letter:uppercase">
            {dayLabel || '…'}
          </span>
          <button
            type="button"
            onClick={() => a.day && a.setDate(shiftDay(a.day, 1))}
            disabled={atToday}
            aria-label={t('nextDay')}
            className="rounded-xl p-2.5 text-gray-500 hover:bg-gray-100 disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {!atToday && a.today && (
          <button
            type="button"
            onClick={() => a.setDate(a.today)}
            className={buttonClass('secondary')}
          >
            {t('today')}
          </button>
        )}
        <p className="w-full text-sm text-gray-500 lg:ml-2 lg:w-auto">{t('hint')}</p>
      </div>

      {a.loading && !a.board ? (
        <PageSpinner />
      ) : a.failed ? (
        <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{t('loadFailed')}</span>
          <button type="button" onClick={() => void a.reload()} className="font-semibold underline">
            {t('retry')}
          </button>
        </div>
      ) : groups.length === 0 ? (
        <EmptyState icon={Users} tone="sky" title={t('emptyTitle')} hint={t('emptyHint')} />
      ) : (
        <div
          className={`grid items-start gap-4 sm:gap-5 lg:grid-cols-[repeat(auto-fill,minmax(24rem,1fr))] ${
            a.loading ? 'opacity-60 transition-opacity' : ''
          }`}
        >
          {groups.map((group) => (
            <GroupCard
              key={group.key}
              group={group}
              marks={marks}
              open={group.key === shownOpen}
              onToggle={() => setOpenKey(group.key === shownOpen ? null : group.key)}
              saving={savingKey === group.key}
              justSaved={justSavedKey === group.key}
              onTap={tap}
              onSave={() => void save(group)}
              onVacation={setVacationFor}
            />
          ))}
        </div>
      )}

      {vacationFor && (
        <VacationModal
          orgId={orgId}
          child={vacationFor}
          day={a.day}
          onClose={() => setVacationFor(null)}
          onDone={() => void a.reload()}
        />
      )}
    </section>
  )
}
