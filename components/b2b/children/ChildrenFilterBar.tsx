'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { ArrowUpDown, CalendarDays, Check, ChevronDown, RotateCcw, Search, X } from 'lucide-react'
import {
  EMPTY_FILTER,
  JOINED_PRESETS,
  isFiltered,
  joinedRange,
  type ChildFilter,
  type ChildSort,
  type GroupChoice,
  type JoinedPreset,
} from '@/lib/b2b/childrenFilter'

/** One look for every choice button on the page, here and in the payment filter. */
export const choiceChip = (active: boolean) =>
  `inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
    active
      ? 'bg-primary-600 text-white shadow-sm'
      : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50 hover:ring-gray-300'
  }`

export const chipCount = (active: boolean) =>
  `ml-2 rounded-full px-1.5 text-xs font-semibold tabular-nums ${
    active ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
  }`

const PRESET_KEY: Record<JoinedPreset, string> = {
  any: 'joinedAny',
  month: 'joinedMonth',
  days30: 'joinedDays30',
  year: 'joinedYear',
  custom: 'joinedCustom',
}

const SORTS: ChildSort[] = ['name', 'newest', 'oldest']
const SORT_KEY: Record<ChildSort, string> = {
  name: 'sortName',
  newest: 'sortNewest',
  oldest: 'sortOldest',
}

const control =
  'inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white px-3.5 text-sm font-medium text-gray-700 shadow-sm ring-1 ring-gray-200 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500'
const controlOn = 'bg-primary-50 text-primary-800 ring-primary-200 hover:bg-primary-50'
const dateInput =
  'w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500'

/** "Joined: last 30 days", or the two days a custom period runs between. */
function useJoinedLabel() {
  const t = useTranslations('b2b.pages.children')
  const locale = useLocale()
  return (filter: ChildFilter) => {
    if (filter.joined === 'any') return t('filterJoinedLabel')
    if (filter.joined !== 'custom')
      return `${t('filterJoinedLabel')}: ${t(PRESET_KEY[filter.joined])}`
    const { from, to } = joinedRange(filter)
    const day = (d: string) =>
      new Date(`${d}T00:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
    if (from && to) return `${day(from)} — ${day(to)}`
    if (from) return `${t('joinedFrom')} ${day(from)}`
    if (to) return `${t('joinedTo')} ${day(to)}`
    return `${t('filterJoinedLabel')}: ${t('joinedCustom')}`
  }
}

/** The "when did they join" menu: a few usual periods, or any two days. */
export function JoinedMenu({
  filter,
  onChange,
  defaultOpen = false,
}: {
  filter: ChildFilter
  onChange: (patch: Partial<ChildFilter>) => void
  defaultOpen?: boolean
}) {
  const t = useTranslations('b2b.pages.children')
  const label = useJoinedLabel()(filter)
  const [open, setOpen] = useState(defaultOpen)
  const root = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const on = filter.joined !== 'any'

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`${control} w-full sm:w-auto ${on ? controlOn : ''}`}
      >
        <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={t('filterJoinedLabel')}
          className="absolute left-0 top-full z-30 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-2xl bg-white p-2 shadow-xl ring-1 ring-gray-200"
        >
          <ul className="space-y-0.5">
            {JOINED_PRESETS.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  aria-pressed={filter.joined === p}
                  onClick={() => {
                    onChange({ joined: p })
                    if (p !== 'custom') setOpen(false)
                  }}
                  className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-left text-sm transition-colors ${
                    filter.joined === p
                      ? 'bg-primary-50 font-semibold text-primary-800'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {t(PRESET_KEY[p])}
                  {filter.joined === p && <Check className="h-4 w-4" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>

          {filter.joined === 'custom' && (
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-gray-100 p-2 pt-3">
              <label className="space-y-1 text-xs font-medium text-gray-500">
                {t('joinedFrom')}
                <input
                  type="date"
                  value={filter.from}
                  max={filter.to || undefined}
                  onChange={(e) => onChange({ from: e.target.value })}
                  className={dateInput}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-gray-500">
                {t('joinedTo')}
                <input
                  type="date"
                  value={filter.to}
                  min={filter.from || undefined}
                  onChange={(e) => onChange({ to: e.target.value })}
                  className={dateInput}
                />
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Find a child in a long list: the name, then one tap on a group, a period of joining, an
 * order. Everything answers at once; what is set can be cleared in one tap.
 */
export function ChildrenFilterBar({
  filter,
  onChange,
  groups,
  withoutGroup,
  shown,
  total,
  noDate,
}: {
  filter: ChildFilter
  onChange: (next: ChildFilter) => void
  groups: GroupChoice[]
  /** children in no group */
  withoutGroup: number
  shown: number
  total: number
  /** children the period filter leaves out because their joining day is unknown */
  noDate: number
}) {
  const t = useTranslations('b2b.pages.children')
  const set = (patch: Partial<ChildFilter>) => onChange({ ...filter, ...patch })
  const narrowed = isFiltered(filter)
  const pick = (id: string) => set({ group: filter.group === id ? 'all' : id })

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={filter.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="min-h-[44px] w-full rounded-2xl border-0 bg-white py-3 pl-11 pr-10 text-sm shadow-sm ring-1 ring-gray-200 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
          {filter.query && (
            <button
              type="button"
              onClick={() => set({ query: '' })}
              aria-label={t('filterReset')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <div className="min-w-0 flex-1 sm:flex-none">
            <JoinedMenu filter={filter} onChange={set} />
          </div>
          <label
            className={`${control} relative shrink-0 ${filter.sort !== 'name' ? controlOn : ''}`}
          >
            <ArrowUpDown className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">{t('sortLabel')}</span>
            <select
              value={filter.sort}
              onChange={(e) => set({ sort: e.target.value as ChildSort })}
              className="cursor-pointer appearance-none bg-transparent pr-5 focus:outline-none"
            >
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {t(SORT_KEY[s])}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 h-4 w-4 text-gray-400"
              aria-hidden="true"
            />
          </label>
        </div>
      </div>

      {groups.length > 0 && (
        <div
          className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label={t('filterGroupLabel')}
        >
          <button
            type="button"
            aria-pressed={filter.group === 'all'}
            onClick={() => set({ group: 'all' })}
            className={choiceChip(filter.group === 'all')}
          >
            {t('filterAllGroups')}
            <span className={chipCount(filter.group === 'all')}>{total}</span>
          </button>
          {groups.map((g) => {
            const active = filter.group === g.id
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={active}
                onClick={() => pick(g.id)}
                className={choiceChip(active)}
              >
                {g.color && (
                  <span
                    aria-hidden="true"
                    className={`mr-2 h-2.5 w-2.5 rounded-full ${active ? 'ring-2 ring-white' : ''}`}
                    style={{ backgroundColor: g.color }}
                  />
                )}
                {g.name}
                <span className={chipCount(active)}>{g.count}</span>
              </button>
            )
          })}
          {withoutGroup > 0 && (
            <button
              type="button"
              aria-pressed={filter.group === 'none'}
              onClick={() => pick('none')}
              className={choiceChip(filter.group === 'none')}
            >
              {t('filterNoGroup')}
              <span className={chipCount(filter.group === 'none')}>{withoutGroup}</span>
            </button>
          )}
        </div>
      )}

      {narrowed && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-500">
          <span aria-live="polite">{t('filterResult', { shown, total })}</span>
          {filter.joined !== 'any' && noDate > 0 && (
            <span className="text-xs text-gray-400">
              {t('joinedNoDateNote', { count: noDate })}
            </span>
          )}
          <button
            type="button"
            onClick={() => onChange({ ...EMPTY_FILTER })}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 font-medium text-primary-700 hover:bg-primary-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t('filterReset')}
          </button>
        </div>
      )}
    </div>
  )
}
