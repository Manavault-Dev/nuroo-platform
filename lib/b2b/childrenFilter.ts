/**
 * Narrowing the list of children: by group, by when they joined, by name, and in what order.
 * Pure, so it answers at once on a list of hundreds.
 */
import type { ChildGroupRef, ChildSummary } from '@/lib/b2b/api/types/children'

export type JoinedPreset = 'any' | 'month' | 'days30' | 'year' | 'custom'
export type ChildSort = 'name' | 'newest' | 'oldest'

export interface ChildFilter {
  query: string
  /** 'all', 'none' (in no group), or a group's id */
  group: string
  joined: JoinedPreset
  /** only for `custom`: YYYY-MM-DD, either may be empty */
  from: string
  to: string
  sort: ChildSort
}

export const EMPTY_FILTER: ChildFilter = {
  query: '',
  group: 'all',
  joined: 'any',
  from: '',
  to: '',
  sort: 'name',
}

export const JOINED_PRESETS: JoinedPreset[] = ['any', 'month', 'days30', 'year', 'custom']

const pad = (n: number) => String(n).padStart(2, '0')
export const dayString = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The first and last day a preset means; null for an open end. */
export function joinedRange(
  filter: Pick<ChildFilter, 'joined' | 'from' | 'to'>,
  today: Date = new Date()
): { from: string | null; to: string | null } {
  switch (filter.joined) {
    case 'month':
      return {
        from: dayString(new Date(today.getFullYear(), today.getMonth(), 1)),
        to: dayString(today),
      }
    case 'days30':
      return {
        from: dayString(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29)),
        to: dayString(today),
      }
    case 'year':
      return { from: dayString(new Date(today.getFullYear(), 0, 1)), to: dayString(today) }
    case 'custom':
      return {
        from: DAY.test(filter.from) ? filter.from : null,
        to: DAY.test(filter.to) ? filter.to : null,
      }
    default:
      return { from: null, to: null }
  }
}

export const hasDateFilter = (filter: ChildFilter, today?: Date): boolean => {
  const r = joinedRange(filter, today)
  return r.from !== null || r.to !== null
}

/** Whether anything narrows the list or changes its order from the plain one. */
export const isFiltered = (f: ChildFilter): boolean =>
  f.query.trim() !== '' || f.group !== 'all' || hasDateFilter(f) || f.sort !== EMPTY_FILTER.sort

const normal = (text: string) => text.toLocaleLowerCase().replaceAll('ё', 'е')

export function filterChildren(
  children: ChildSummary[],
  filter: ChildFilter,
  today: Date = new Date()
): ChildSummary[] {
  const query = normal(filter.query.trim())
  const range = joinedRange(filter, today)
  const dated = range.from !== null || range.to !== null
  const out = children.filter((c) => {
    if (query && !normal(c.name).includes(query)) return false
    if (filter.group === 'none') {
      if ((c.groups ?? []).length > 0) return false
    } else if (filter.group !== 'all') {
      if (!(c.groups ?? []).some((g) => g.id === filter.group)) return false
    }
    if (dated) {
      // a child with no known day cannot be said to fall inside a period
      if (!c.enrolledAt) return false
      if (range.from && c.enrolledAt < range.from) return false
      if (range.to && c.enrolledAt > range.to) return false
    }
    return true
  })
  if (filter.sort === 'name') {
    return out.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  }
  const sign = filter.sort === 'newest' ? -1 : 1
  return out.sort((a, b) => {
    // children without a day go last in either direction
    if (!a.enrolledAt && !b.enrolledAt) return a.name.localeCompare(b.name, 'ru')
    if (!a.enrolledAt) return 1
    if (!b.enrolledAt) return -1
    return sign * a.enrolledAt.localeCompare(b.enrolledAt) || a.name.localeCompare(b.name, 'ru')
  })
}

export interface GroupChoice extends ChildGroupRef {
  count: number
}

/** The groups that have children in this list, biggest first, and how many children sit in none. */
export function groupChoices(children: ChildSummary[]): {
  groups: GroupChoice[]
  none: number
} {
  const byId = new Map<string, GroupChoice>()
  let none = 0
  for (const c of children) {
    const groups = c.groups ?? []
    if (groups.length === 0) none++
    for (const g of groups) {
      const known = byId.get(g.id)
      if (known) known.count++
      else byId.set(g.id, { ...g, count: 1 })
    }
  }
  const groups = [...byId.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru')
  )
  return { groups, none }
}

/** Children the date filter has to leave out because nobody knows when they joined. */
export const withoutJoinDate = (children: ChildSummary[]): number =>
  children.filter((c) => !c.enrolledAt).length

const KEY = (orgId: string) => `nuroo.children.filter.${orgId}`

/** The filter the person left on, for when they come back from a child's page. */
export function loadFilter(orgId: string): ChildFilter {
  try {
    const raw = window.sessionStorage.getItem(KEY(orgId))
    if (!raw) return EMPTY_FILTER
    const v = JSON.parse(raw) as Partial<ChildFilter>
    return {
      query: typeof v.query === 'string' ? v.query : '',
      group: typeof v.group === 'string' ? v.group : 'all',
      joined: JOINED_PRESETS.includes(v.joined as JoinedPreset)
        ? (v.joined as JoinedPreset)
        : 'any',
      from: typeof v.from === 'string' && DAY.test(v.from) ? v.from : '',
      to: typeof v.to === 'string' && DAY.test(v.to) ? v.to : '',
      sort: v.sort === 'newest' || v.sort === 'oldest' ? v.sort : 'name',
    }
  } catch {
    return EMPTY_FILTER
  }
}

export function saveFilter(orgId: string, filter: ChildFilter): void {
  try {
    if (isFiltered(filter)) window.sessionStorage.setItem(KEY(orgId), JSON.stringify(filter))
    else window.sessionStorage.removeItem(KEY(orgId))
  } catch {
    // storage can be blocked; the filter then simply does not outlive the page
  }
}
