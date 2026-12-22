/**
 * The small rules of the attendance screen. A child nobody has marked is "not marked": that is
 * not the same as present, it counts nowhere. A teacher taps "everyone is here" once and then
 * the few who are not. Pure: no screen, no network.
 */
import type { AttendanceChild, AttendanceGroup, DayStatus, ShownDayStatus } from './api'

/** What a child shows as on screen: nothing saved yet means "not marked". */
export type Mark = DayStatus | 'vacation' | 'none'

export const effective = (status: ShownDayStatus): Mark => status ?? 'none'

/** What a tap can lead to: a status, or "not marked" again. */
export type TapMark = DayStatus | 'none'

/**
 * One tap on a child. Not marked becomes present, present becomes absent (after "everyone is
 * here" this is the one tap that matters), absent becomes late, late goes back to not marked;
 * a child on vacation who turned up is simply present.
 */
export function nextMark(mark: Mark): TapMark {
  if (mark === 'none') return 'present'
  if (mark === 'present') return 'absent'
  if (mark === 'absent') return 'late'
  if (mark === 'late') return 'none'
  return 'present'
}

/** "Everyone is here": every child still not marked becomes present; the rest stay as they are. */
export function markAllPresent(children: AttendanceChild[], marks: Marks): Marks {
  const next: Marks = { ...marks }
  for (const c of children) {
    if ((marks[c.childId] ?? effective(c.status)) === 'none') next[c.childId] = 'present'
  }
  return next
}

export type Marks = Record<string, Mark>

export const marksOf = (children: AttendanceChild[]): Marks =>
  Object.fromEntries(children.map((c) => [c.childId, effective(c.status)]))

export function countMarks(children: AttendanceChild[], marks: Marks) {
  const counts = { present: 0, absent: 0, late: 0, vacation: 0, none: 0 }
  for (const c of children) counts[marks[c.childId] ?? effective(c.status)] += 1
  return counts
}

/** Has anything changed since what was loaded? */
export function isChanged(children: AttendanceChild[], marks: Marks): boolean {
  return children.some((c) => (marks[c.childId] ?? effective(c.status)) !== effective(c.status))
}

/**
 * What to save for a group: every child with the status shown. Left out: children on vacation
 * who still are (their days are not marked at all) and children who were not marked and still are
 * (there is nothing to write). A mark taken back is sent as `none`, so the server drops it.
 */
export function entriesToSave(
  children: AttendanceChild[],
  marks: Marks
): Array<{ childId: string; status: TapMark }> {
  const entries: Array<{ childId: string; status: TapMark }> = []
  for (const c of children) {
    const mark = marks[c.childId] ?? effective(c.status)
    if (mark === 'vacation') continue
    if (mark === 'none' && effective(c.status) === 'none') continue
    entries.push({ childId: c.childId, status: mark })
  }
  return entries
}

/**
 * Where a group stands today: no children to mark, not marked yet, marked, marked and changed
 * since (taps not saved), or saved with some children still not marked.
 */
export type GroupState = 'empty' | 'todo' | 'changed' | 'partial' | 'done'

export function groupState(group: AttendanceGroup, marks: Marks): GroupState {
  if (group.children.length === 0) return 'empty'
  if (isChanged(group.children, marks)) return 'changed'
  if (!group.markedAt) return 'todo'
  const unmarked = group.children.some((c) => (marks[c.childId] ?? effective(c.status)) === 'none')
  return unmarked ? 'partial' : 'done'
}

const waiting = (state: GroupState) =>
  state === 'todo' || state === 'changed' || state === 'partial'

/**
 * The group to show when the day opens: the first one still waiting to be marked, else the
 * first with children, else the first at all.
 */
export function firstGroupToShow(groups: AttendanceGroup[], marks: Marks): string | null {
  return (
    groups.find((g) => waiting(groupState(g, marks)))?.key ??
    groups.find((g) => g.children.length > 0)?.key ??
    groups[0]?.key ??
    null
  )
}

/**
 * After a group is saved: the next group still waiting, looking forward and then from the
 * start; null when every group is done (the saved one stays on screen).
 */
export function nextGroupToMark(
  groups: AttendanceGroup[],
  marks: Marks,
  savedKey: string
): string | null {
  const at = groups.findIndex((g) => g.key === savedKey)
  const order = [...groups.slice(at + 1), ...groups.slice(0, Math.max(at, 0))]
  return order.find((g) => g.key !== savedKey && waiting(groupState(g, marks)))?.key ?? null
}

/** The day's progress: groups with children, and how many of them are marked and saved. */
export function dayProgress(groups: AttendanceGroup[], marks: Marks) {
  const states = groups.map((g) => groupState(g, marks)).filter((s) => s !== 'empty')
  return { done: states.filter((s) => s === 'done').length, total: states.length }
}

/** The day before or after, as YYYY-MM-DD (the calendar day, whatever the time zone). */
export function shiftDay(day: string, by: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + by))
  return date.toISOString().slice(0, 10)
}
