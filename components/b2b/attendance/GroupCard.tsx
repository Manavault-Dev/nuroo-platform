'use client'

import { useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import { countMarks, isChanged } from '@/lib/b2b/attendance'
import { GroupBody, type GroupBodyProps } from './GroupBody'

const HEX = /^#[0-9a-f]{3,8}$/i

type Props = Omit<GroupBodyProps, 'wide'>

/** The group picked in the list on a computer: its name and the day's counts over its children. */
export function GroupCard({
  group,
  marks,
  saving,
  justSaved,
  onTap,
  onAllPresent,
  onSave,
  onVacation,
}: Props) {
  const t = useTranslations('b2b.pages.attendance')
  const counts = countMarks(group.children, marks)
  const changed = isChanged(group.children, marks)
  const saved = !!group.markedAt
  const name = group.key === 'none' ? t('noGroup') : group.name

  return (
    <section
      aria-label={name}
      className="flex flex-col rounded-2xl border border-gray-200 bg-white shadow-sm"
    >
      <header className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
        <span
          className="h-3 w-3 shrink-0 rounded-full bg-gray-300"
          style={
            group.color && HEX.test(group.color) ? { backgroundColor: group.color } : undefined
          }
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-lg font-bold text-gray-900">{name}</h2>
            {saved && !changed && (
              <Check className="h-4 w-4 shrink-0 text-emerald-500" aria-label={t('groupDone')} />
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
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
            {counts.none > 0 && (
              <span className="font-semibold text-gray-500">
                {t('count.none', { count: counts.none })}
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
          </div>
        </div>
      </header>

      <GroupBody
        group={group}
        marks={marks}
        saving={saving}
        justSaved={justSaved}
        onTap={onTap}
        onAllPresent={onAllPresent}
        onSave={onSave}
        onVacation={onVacation}
        wide
      />
    </section>
  )
}
