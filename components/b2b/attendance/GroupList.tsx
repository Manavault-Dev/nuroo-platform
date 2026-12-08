'use client'

import { useTranslations } from 'next-intl'
import type { AttendanceGroup } from '@/lib/b2b/api'
import { countMarks, groupState, type Marks } from '@/lib/b2b/attendance'
import { DayProgress, GroupDot, GroupStatusLine } from './groupBits'

interface Props {
  groups: AttendanceGroup[]
  marks: Marks
  selectedKey: string | null
  onSelect: (key: string) => void
}

/**
 * The groups of the day on a computer, one row each: who came out of how many, and whether
 * the group is marked. Picking a row shows its children beside the list.
 */
export function GroupList({ groups, marks, selectedKey, onSelect }: Props) {
  const t = useTranslations('b2b.pages.attendance')

  return (
    <nav
      aria-label={t('groupsTitle')}
      className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
    >
      <div className="border-b border-gray-100 px-4 py-3">
        <DayProgress groups={groups} marks={marks} />
      </div>

      <ul className="divide-y divide-gray-100 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
        {groups.map((group) => {
          const state = groupState(group, marks)
          const selected = group.key === selectedKey
          const counts = countMarks(group.children, marks)
          const name = group.key === 'none' ? t('noGroup') : group.name
          return (
            <li key={group.key}>
              <button
                type="button"
                onClick={() => onSelect(group.key)}
                aria-current={selected ? 'true' : undefined}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400 ${
                  selected ? 'bg-primary-50' : 'hover:bg-gray-50'
                } ${state === 'empty' && !selected ? 'opacity-60' : ''}`}
              >
                <GroupDot color={group.color} />
                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate text-sm font-semibold ${
                      selected ? 'text-primary-800' : 'text-gray-900'
                    }`}
                  >
                    {name}
                  </span>
                  <GroupStatusLine group={group} marks={marks} />
                </span>
                {state !== 'empty' && (
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-700">
                    {t('presentOf', {
                      present: counts.present + counts.late,
                      total: group.children.length,
                    })}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
