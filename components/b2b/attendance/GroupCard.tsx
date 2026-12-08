'use client'

import { useLocale, useTranslations } from 'next-intl'
import { Check, ChevronDown, Plane } from 'lucide-react'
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
  present: 'border-gray-100 bg-white hover:bg-gray-50',
  absent: 'border-rose-200 bg-rose-50',
  late: 'border-amber-200 bg-amber-50',
  vacation: 'border-sky-200 bg-sky-50',
}
const AVATAR: Record<Mark, string> = {
  present: 'bg-gray-100 text-gray-600',
  absent: 'bg-rose-200 text-rose-800',
  late: 'bg-amber-200 text-amber-800',
  vacation: 'bg-sky-200 text-sky-800',
}
const LABEL: Record<Mark, string> = {
  present: 'text-emerald-700',
  absent: 'font-bold text-rose-700',
  late: 'font-bold text-amber-700',
  vacation: 'font-semibold text-sky-700',
}

const HEX = /^#[0-9a-f]{3,8}$/i

interface Props {
  group: AttendanceGroup
  marks: Marks
  /** below the desktop breakpoint a group folds up; on a wide screen every group is always open */
  open: boolean
  onToggle: () => void
  saving: boolean
  justSaved: boolean
  onTap: (child: AttendanceChild) => void
  onSave: () => void
  onVacation: (child: AttendanceChild) => void
}

/**
 * One group of the day: its children, what a tap does to each, and its own save button. On a
 * wide screen all the groups sit side by side, so nothing is hidden behind a swipe.
 */
export function GroupCard({
  group,
  marks,
  open,
  onToggle,
  saving,
  justSaved,
  onTap,
  onSave,
  onVacation,
}: Props) {
  const t = useTranslations('b2b.pages.attendance')
  const locale = useLocale()

  const counts = countMarks(group.children, marks)
  const changed = isChanged(group.children, marks)
  const saved = !!group.markedAt
  const toSave = entriesToSave(group.children, marks)
  const name = group.key === 'none' ? t('noGroup') : group.name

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
    <section className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 border-b border-gray-100 px-4 py-3 text-left lg:pointer-events-none"
      >
        <span
          className="h-3 w-3 shrink-0 rounded-full bg-gray-300"
          style={
            group.color && HEX.test(group.color) ? { backgroundColor: group.color } : undefined
          }
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-base font-bold text-gray-900">{name}</span>
            {saved && !changed && (
              <Check className="h-4 w-4 shrink-0 text-emerald-500" aria-label={t('groupDone')} />
            )}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
            <span className="font-semibold text-emerald-700">
              {t('count.present', { count: counts.present })}
            </span>
            {counts.absent > 0 && (
              <span className="font-semibold text-rose-700">
                {t('count.absent', { count: counts.absent })}
              </span>
            )}
            {counts.late > 0 && (
              <span className="font-semibold text-amber-700">
                {t('count.late', { count: counts.late })}
              </span>
            )}
            {counts.vacation > 0 && (
              <span className="font-semibold text-sky-700">
                {t('count.vacation', { count: counts.vacation })}
              </span>
            )}
            {group.ownerName && group.key !== 'none' && (
              <span className="text-gray-400">{group.ownerName}</span>
            )}
          </span>
        </span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-gray-400 transition-transform lg:hidden ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <div className={`${open ? 'flex' : 'hidden'} flex-1 flex-col lg:flex`}>
        {group.children.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">{t('emptyGroup')}</p>
        ) : (
          <ul className="flex-1 space-y-1.5 p-3">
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
        )}

        {/* the one button of this group */}
        {group.children.length > 0 && (
          <div className="sticky bottom-0 border-t border-gray-100 bg-white/95 p-3 backdrop-blur">
            {saved && !changed ? (
              <div
                className={`${buttonClass('secondary', true)} pointer-events-none w-full justify-center !text-emerald-700`}
                aria-live="polite"
              >
                <Check className="h-5 w-5" aria-hidden="true" />
                {justSaved ? t('saved') : t('savedAt', { time: timeOf(group.markedAt!) })}
              </div>
            ) : (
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
                  : counts.absent + counts.late === 0
                    ? t('doneAll')
                    : t('save')}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
