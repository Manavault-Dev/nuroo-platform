'use client'

import { useLocale, useTranslations } from 'next-intl'
import { Check, CheckCheck, Plane } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { buttonClass } from '@/components/ui/Button'
import type { AttendanceChild, AttendanceGroup } from '@/lib/b2b/api'
import {
  countMarks,
  effective,
  entriesToSave,
  isChanged,
  nextMark,
  type Mark,
  type Marks,
} from '@/lib/b2b/attendance'

const ROW: Record<Mark, string> = {
  none: 'border-dashed border-gray-300 bg-gray-50 hover:bg-gray-100',
  present: 'border-gray-100 bg-white hover:bg-gray-50',
  absent: 'border-rose-200 bg-rose-50',
  late: 'border-amber-200 bg-amber-50',
  vacation: 'border-sky-200 bg-sky-50',
}
const AVATAR: Record<Mark, string> = {
  none: 'bg-gray-200 text-gray-500',
  present: 'bg-gray-100 text-gray-600',
  absent: 'bg-rose-200 text-rose-800',
  late: 'bg-amber-200 text-amber-800',
  vacation: 'bg-sky-200 text-sky-800',
}
const LABEL: Record<Mark, string> = {
  none: 'text-gray-500',
  present: 'text-emerald-700',
  absent: 'font-bold text-rose-700',
  late: 'font-bold text-amber-700',
  vacation: 'font-semibold text-sky-700',
}

export interface GroupBodyProps {
  group: AttendanceGroup
  marks: Marks
  saving: boolean
  justSaved: boolean
  onTap: (child: AttendanceChild) => void
  /** "everyone is here": the children not marked yet become present */
  onAllPresent: () => void
  onSave: () => void
  onVacation: (child: AttendanceChild) => void
  /** two columns of children on a wide screen */
  wide?: boolean
}

/**
 * What a teacher works with in a group: its children, what a tap does to each, and the one
 * save button. Shared by the panel on a computer and the open group on a phone.
 */
export function GroupBody({
  group,
  marks,
  saving,
  justSaved,
  onTap,
  onAllPresent,
  onSave,
  onVacation,
  wide = false,
}: GroupBodyProps) {
  const t = useTranslations('b2b.pages.attendance')
  const locale = useLocale()

  const counts = countMarks(group.children, marks)
  const changed = isChanged(group.children, marks)
  const saved = !!group.markedAt
  const toSave = entriesToSave(group.children, marks)

  const dayShort = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })

  const label = (child: AttendanceChild, mark: Mark) => {
    if (mark !== 'vacation') return t(`status.${mark}`)
    const reason = t(`status.reason.${child.vacation?.reason ?? 'vacation'}`)
    return child.vacation?.to
      ? t('status.until', { reason, date: dayShort(child.vacation.to) })
      : reason
  }

  return (
    <div className="flex flex-1 flex-col">
      {group.children.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-gray-500">{t('emptyGroup')}</p>
      ) : (
        <>
          {counts.none > 0 && (
            <div className="px-4 pt-4">
              <button
                type="button"
                onClick={onAllPresent}
                className={`${buttonClass('soft', true)} w-full justify-center whitespace-nowrap`}
              >
                <CheckCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                {t('allPresent', { count: counts.none })}
              </button>
            </div>
          )}
          <ul className={`grid flex-1 gap-2 p-4 ${wide ? 'xl:grid-cols-2' : ''}`}>
            {group.children.map((child) => {
              const mark = marks[child.childId] ?? effective(child.status)
              return (
                <li key={child.childId} className="flex items-stretch gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTap(child)}
                    aria-label={`${child.name}: ${label(child, mark)} — ${t('tapTo', { next: t(`status.${nextMark(mark)}`) })}`}
                    className={`flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-xl border px-3 py-1.5 text-left transition-colors active:scale-[0.99] ${ROW[mark]}`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${AVATAR[mark]}`}
                      aria-hidden="true"
                    >
                      {(child.name || '·')[0]?.toUpperCase()}
                    </span>
                    {/* the name is what a teacher looks for: it wraps rather than being cut */}
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-semibold leading-5 text-gray-900">
                        {child.name}
                      </span>
                      <span className={`mt-0.5 block text-[13px] leading-4 ${LABEL[mark]}`}>
                        {label(child, mark)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onVacation(child)}
                    aria-label={t('vacation.open', { name: child.name })}
                    title={t('vacation.open', { name: child.name })}
                    className="flex w-11 shrink-0 items-center justify-center rounded-xl border border-gray-100 bg-white text-gray-400 hover:bg-gray-50 hover:text-sky-600"
                  >
                    <Plane className="h-5 w-5" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {/* the one button of this group: it rides along the bottom of the screen while the
          group's children scroll by, then rests under the last child */}
      {group.children.length > 0 && (
        <div className="sticky bottom-0 z-10 rounded-b-2xl border-t border-gray-100 bg-white/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
          {saved && !changed ? (
            <div
              className={`${buttonClass('secondary', true)} pointer-events-none w-full justify-center !text-emerald-700`}
              aria-live="polite"
            >
              <Check className="h-5 w-5" aria-hidden="true" />
              {justSaved ? t('saved') : t('savedAt', { time: timeOf(group.markedAt!) })}
            </div>
          ) : (
            <>
              {counts.none > 0 && (
                <p className="mb-2 text-center text-sm text-gray-500">
                  {t('unmarkedNote', { count: counts.none })}
                </p>
              )}
              <button
                type="button"
                onClick={onSave}
                disabled={saving || toSave.length === 0}
                className={`${buttonClass('primary', true)} w-full justify-center`}
              >
                {saving ? (
                  <Spinner size="sm" className="!text-white" />
                ) : (
                  <Check className="h-5 w-5" aria-hidden="true" />
                )}
                {saved
                  ? t('saveChanges')
                  : counts.none === 0 && counts.absent + counts.late === 0
                    ? t('doneAll')
                    : t('save')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
