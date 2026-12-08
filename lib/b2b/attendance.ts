/**
 * The small rules of the attendance screen. Everyone counts as present until someone says
 * otherwise, so a teacher only touches the few children who are not there. Pure: no screen,
 * no network.
 */
import type { AttendanceChild, AttendanceGroup, DayStatus, ShownDayStatus } from './api'

/** What a child counts as on screen: nothing saved yet means present. */
export type Mark = DayStatus | 'vacation'

export const effective = (status: ShownDayStatus): Mark => status ?? 'present'

/**
 * One tap on a child. Present becomes absent (the common case: one tap), absent becomes late,
 * late goes back to present; a child on vacation who turned up is simply present.
 */
export function nextMark(mark: Mark): DayStatus {
  if (mark === 'present') return 'absent'
  if (mark === 'absent') return 'late'
  return 'present'
}

export type Marks = Record<string, Mark>

export const marksOf = (children: AttendanceChild[]): Marks =>
  Object.fromEntries(children.map((c) => [c.childId, effective(c.status)]))

export function countMarks(children: AttendanceChild[], marks: Marks) {
  const counts = { present: 0, absent: 0, late: 0, vacation: 0 }
  for (const c of children) counts[marks[c.childId] ?? effective(c.status)] += 1
  return counts
}

/** Has anything changed since what was loaded? */
export function isChanged(children: AttendanceChild[], marks: Marks): boolean {
  return children.some((c) => (marks[c.childId] ?? effective(c.status)) !== effective(c.status))
}

/**
 * What to save for a group: every child with the status shown, except children who are on
 * vacation and still are — their days are not marked at all.
 */
export function entriesToSave(
  children: AttendanceChild[],
  marks: Marks
): Array<{ childId: string; status: DayStatus }> {
  const entries: Array<{ childId: string; status: DayStatus }> = []
  for (const c of children) {
    const mark = marks[c.childId] ?? effective(c.status)
    if (mark !== 'vacation') entries.push({ childId: c.childId, status: mark })
  }
  return entries
}

/**
 * Where a group stands today: no children to mark, not marked yet, marked, or marked and
 * changed since (taps not saved).
 */
export type GroupState = 'empty' | 'todo' | 'changed' | 'done'

export function groupState(group: AttendanceGroup, marks: Marks): GroupState {
  if (group.children.length === 0) return 'empty'
  if (isChanged(group.children, marks)) return 'changed'
  return group.markedAt ? 'done' : 'todo'
}

const waiting = (state: GroupState) => state === 'todo' || state === 'changed'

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
