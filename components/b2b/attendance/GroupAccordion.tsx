'use client'

import { useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'
import type { AttendanceChild, AttendanceGroup } from '@/lib/b2b/api'
import { countMarks, groupState, type Marks } from '@/lib/b2b/attendance'
import { GroupBody } from './GroupBody'
import { DayProgress, GroupDot, GroupStatusLine } from './groupBits'

interface Props {
  groups: AttendanceGroup[]
  marks: Marks
  /** the one open group; null when all are folded */
  openKey: string | null
  onToggle: (key: string) => void
  savingKey: string | null
  justSavedKey: string | null
  onTap: (child: AttendanceChild) => void
  onAllPresent: (group: AttendanceGroup) => void
  onSave: (group: AttendanceGroup) => void
  onVacation: (child: AttendanceChild) => void
}

/**
 * The groups on a phone or a tablet: every group in one list with where it stands, one open
 * at a time. A tap opens a group; saving it opens the next one still waiting. Groups without
 * children sit at the end.
 */
export function GroupAccordion({
  groups,
  marks,
  openKey,
  onToggle,
  savingKey,
  justSavedKey,
  onTap,
  onAllPresent,
  onSave,
  onVacation,
}: Props) {
  const t = useTranslations('b2b.pages.attendance')
  const ordered = [
    ...groups.filter((g) => g.children.length > 0),
    ...groups.filter((g) => g.children.length === 0),
  ]

  // a group that opens comes up to the top, also when saving opens the next one by itself;
  // only after the person's own tap or save, never because the day changed under them
  const sections = useRef(new Map<string, HTMLElement>())
  const scrollUntil = useRef(0)
  const byPerson = () => {
    // a save can take a while; past this the open group changing is not their doing
    scrollUntil.current = Date.now() + 15_000
  }
  useEffect(() => {
    if (Date.now() > scrollUntil.current) return
    scrollUntil.current = 0
    if (!openKey) return
    const el = sections.current.get(openKey)
    if (!el) return
    const top = el.getBoundingClientRect().top
    // already where the eye is (just under the top bar): leave the page alone
    if (top >= 48 && top <= window.innerHeight / 3) return
    requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [openKey])

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
        <DayProgress groups={groups} marks={marks} />
      </div>

      {ordered.map((group) => {
        const open = group.key === openKey
        const state = groupState(group, marks)
        const counts = countMarks(group.children, marks)
        const name = group.key === 'none' ? t('noGroup') : group.name
        const bodyId = `attendance-group-${group.key}`
        return (
          <section
            key={group.key}
            ref={(el) => {
              if (el) sections.current.set(group.key, el)
              else sections.current.delete(group.key)
            }}
            aria-label={name}
            className={`scroll-mt-16 rounded-2xl border bg-white shadow-sm transition-colors ${
              open ? 'border-primary-200 ring-1 ring-primary-100' : 'border-gray-200'
            } ${state === 'empty' && !open ? 'opacity-70' : ''}`}
          >
            <h3>
              <button
                type="button"
                onClick={() => {
                  byPerson()
                  onToggle(group.key)
                }}
                aria-expanded={open}
                aria-controls={bodyId}
                className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400"
              >
                <GroupDot color={group.color} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-gray-900">{name}</span>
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
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-gray-400 transition-transform ${
                    open ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </h3>
            {open && (
              <div id={bodyId} className="border-t border-gray-100">
                <GroupBody
                  group={group}
                  marks={marks}
                  saving={savingKey === group.key}
                  justSaved={justSavedKey === group.key}
                  onTap={onTap}
                  onAllPresent={() => onAllPresent(group)}
                  onSave={() => {
                    byPerson()
                    onSave(group)
                  }}
                  onVacation={onVacation}
                />
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
