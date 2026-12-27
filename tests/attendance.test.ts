import { describe, it, expect } from 'vitest'
import type { AttendanceChild, AttendanceGroup } from '@/lib/b2b/api'
import {
  countMarks,
  dayProgress,
  effective,
  entriesToSave,
  firstGroupToShow,
  groupState,
  isChanged,
  markAllPresent,
  marksOf,
  nextGroupToMark,
  nextMark,
  shiftDay,
} from '@/lib/b2b/attendance'

const child = (id: string, status: AttendanceChild['status'] = null): AttendanceChild => ({
  childId: id,
  name: id,
  status,
  vacation: status === 'vacation' ? { from: '2026-12-01', to: null, reason: 'vacation' } : null,
})

describe('a tap on a child', () => {
  it('goes round: not marked, present, absent, late, and back to not marked', () => {
    expect(nextMark('none')).toBe('present')
    expect(nextMark('present')).toBe('absent')
    expect(nextMark('absent')).toBe('late')
    expect(nextMark('late')).toBe('none')
  })

  it('makes a child who is on vacation present: they came after all', () => {
    expect(nextMark('vacation')).toBe('present')
  })
})

describe('a child nobody marked is not present, just not marked', () => {
  it('shows a day nobody marked as not marked, and counts nobody as present', () => {
    expect(effective(null)).toBe('none')
    const kids = [child('a'), child('b'), child('c', 'absent'), child('d', 'vacation')]
    expect(countMarks(kids, marksOf(kids))).toEqual({
      present: 0,
      absent: 1,
      late: 0,
      vacation: 1,
      none: 2,
    })
  })

  it('counts what the teacher changed', () => {
    const kids = [child('a'), child('b'), child('c')]
    const marks = { ...marksOf(kids), a: nextMark('none'), b: 'absent' as const }
    expect(countMarks(kids, marks)).toEqual({
      present: 1,
      absent: 1,
      late: 0,
      vacation: 0,
      none: 1,
    })
  })
})

describe('"everyone is here"', () => {
  it('makes the children still not marked present and leaves the others alone', () => {
    const kids = [child('a'), child('b', 'absent'), child('c'), child('v', 'vacation')]
    const marks = markAllPresent(kids, marksOf(kids))
    expect(marks).toEqual({ a: 'present', b: 'absent', c: 'present', v: 'vacation' })
  })

  it('keeps what was tapped meanwhile', () => {
    const kids = [child('a'), child('b')]
    const marks = markAllPresent(kids, { ...marksOf(kids), a: 'late' })
    expect(marks).toEqual({ a: 'late', b: 'present' })
  })
})

describe('what has changed', () => {
  it('is nothing until a child is tapped', () => {
    const kids = [child('a'), child('b', 'absent')]
    expect(isChanged(kids, marksOf(kids))).toBe(false)
    expect(isChanged(kids, { ...marksOf(kids), a: 'absent' })).toBe(true)
  })

  it('sees a child put back as it was as no change', () => {
    const kids = [child('a', 'absent')]
    expect(isChanged(kids, { a: 'late' })).toBe(true)
    expect(isChanged(kids, { a: 'absent' })).toBe(false)
  })

  it('sees a mark taken back as a change', () => {
    expect(isChanged([child('a', 'present')], { a: 'none' })).toBe(true)
  })
})

describe('what is saved', () => {
  it('is every marked child with the status shown, so one press records the whole group', () => {
    const kids = [child('a'), child('b'), child('c')]
    const marks = markAllPresent(kids, marksOf(kids))
    expect(entriesToSave(kids, { ...marks, b: 'absent' })).toEqual([
      { childId: 'a', status: 'present' },
      { childId: 'b', status: 'absent' },
      { childId: 'c', status: 'present' },
    ])
  })

  it('leaves out children nobody marked: there is nothing to write for them', () => {
    const kids = [child('a'), child('b')]
    expect(entriesToSave(kids, { a: 'present', b: 'none' })).toEqual([
      { childId: 'a', status: 'present' },
    ])
    expect(entriesToSave(kids, marksOf(kids))).toEqual([])
  })

  it('sends a mark that was taken back as "none"', () => {
    const kids = [child('a', 'present')]
    expect(entriesToSave(kids, { a: 'none' })).toEqual([{ childId: 'a', status: 'none' }])
  })

  it('leaves out a child who is on vacation and still is', () => {
    const kids = [child('a', 'present'), child('v', 'vacation')]
    expect(entriesToSave(kids, marksOf(kids))).toEqual([{ childId: 'a', status: 'present' }])
  })

  it('saves a child on vacation who came', () => {
    const kids = [child('v', 'vacation')]
    expect(entriesToSave(kids, { v: 'present' })).toEqual([{ childId: 'v', status: 'present' }])
  })
})

describe('moving between days', () => {
  it('goes to the day before and after, across months and years', () => {
    expect(shiftDay('2026-12-05', -1)).toBe('2026-12-04')
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30')
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDay('2028-03-01', -1)).toBe('2028-02-29')
  })
})

const group = (
  key: string,
  children: AttendanceChild[],
  markedAt: string | null = null
): AttendanceGroup => ({ key, name: key, color: null, ownerName: null, children, markedAt })

describe('the list of groups', () => {
  const saved = '2026-12-08T04:15:00Z'
  const kids = (...ids: string[]) => ids.map((id) => child(id))
  const marked = (...ids: string[]) => ids.map((id) => child(id, 'present'))

  it('tells an empty group, one to mark, one marked, one changed since and one half marked', () => {
    const done = group('m', marked('a'), saved)
    expect(groupState(group('e', []), {})).toBe('empty')
    expect(groupState(group('t', kids('b')), marksOf(kids('b')))).toBe('todo')
    expect(groupState(done, marksOf(done.children))).toBe('done')
    expect(groupState(done, { a: 'absent' })).toBe('changed')
    const half = group('h', [child('x', 'present'), child('y')], saved)
    expect(groupState(half, marksOf(half.children))).toBe('partial')
  })

  it('counts a child on vacation as settled: a group with only those is done once saved', () => {
    const g = group('v', [child('x', 'present'), child('y', 'vacation')], saved)
    expect(groupState(g, marksOf(g.children))).toBe('done')
  })

  it('opens the day on the first group still waiting, not on an empty or a marked one', () => {
    const groups = [group('e', []), group('m', marked('a'), saved), group('t', kids('b'))]
    const marks = marksOf(groups.flatMap((g) => g.children))
    expect(firstGroupToShow(groups, marks)).toBe('t')
    // all marked: the first one with children
    expect(firstGroupToShow(groups.slice(0, 2), marks)).toBe('m')
    expect(firstGroupToShow([], {})).toBeNull()
  })

  it('moves on to the next group waiting after a save, wrapping round to the start', () => {
    const groups = [group('a', kids('1')), group('b', marked('2'), saved), group('c', kids('3'))]
    const marks = marksOf(groups.flatMap((g) => g.children))
    expect(nextGroupToMark(groups, marks, 'a')).toBe('c')
    expect(nextGroupToMark(groups, marks, 'c')).toBe('a')
    // nothing else waiting: stay where we are
    expect(
      nextGroupToMark([group('a', kids('1')), group('b', marked('2'), saved)], marks, 'a')
    ).toBeNull()
  })

  it('counts the day in groups that have children', () => {
    const groups = [group('e', []), group('m', marked('a'), saved), group('t', kids('b'))]
    expect(dayProgress(groups, marksOf(groups.flatMap((g) => g.children)))).toEqual({
      done: 1,
      total: 2,
    })
  })

  it('does not count a half marked group as done', () => {
    const half = group('h', [child('x', 'present'), child('y')], saved)
    expect(dayProgress([half], marksOf(half.children))).toEqual({ done: 0, total: 1 })
  })
})
