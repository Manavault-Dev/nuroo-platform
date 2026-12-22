'use client'

import { useLocale, useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import type { AttendanceGroup } from '@/lib/b2b/api'
import { dayProgress, groupState, type GroupState, type Marks } from '@/lib/b2b/attendance'

const HEX = /^#[0-9a-f]{3,8}$/i

const STATE_TEXT: Record<GroupState, string> = {
  todo: 'text-amber-700',
  changed: 'font-semibold text-rose-700',
  partial: 'font-semibold text-amber-700',
  done: 'text-emerald-700',
  empty: 'text-gray-400',
}

/** The group's colour, as on the Groups page. */
export function GroupDot({ color, size = 'sm' }: { color: string | null; size?: 'sm' | 'md' }) {
  return (
    <span
      className={`shrink-0 rounded-full bg-gray-300 ${size === 'md' ? 'h-3 w-3' : 'h-2.5 w-2.5'}`}
      style={color && HEX.test(color) ? { backgroundColor: color } : undefined}
      aria-hidden="true"
    />
  )
}

/** Where a group stands today, in a few words: not marked, not saved, or marked at what time. */
export function GroupStatusLine({ group, marks }: { group: AttendanceGroup; marks: Marks }) {
  const t = useTranslations('b2b.pages.attendance')
  const locale = useLocale()
  const state = groupState(group, marks)
  return (
    <span className={`mt-0.5 flex items-center gap-1 text-xs ${STATE_TEXT[state]}`}>
      {state === 'done' && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
      {state === 'done'
        ? t('savedAt', {
            time: new Date(group.markedAt!).toLocaleTimeString(locale, {
              hour: '2-digit',
              minute: '2-digit',
            }),
          })
        : t(`state.${state}`)}
    </span>
  )
}

/** How many of the day's groups are marked, in words and as a bar. */
export function DayProgress({ groups, marks }: { groups: AttendanceGroup[]; marks: Marks }) {
  const t = useTranslations('b2b.pages.attendance')
  const progress = dayProgress(groups, marks)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-gray-900">{t('groupsTitle')}</h2>
        <span className="text-xs tabular-nums text-gray-500">{t('progress', progress)}</span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.done}
        aria-label={t('progress', progress)}
      >
        <div
          className="h-full rounded-full bg-emerald-500 transition-[width]"
          style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
        />
      </div>
    </div>
  )
}
