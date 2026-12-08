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
  it('takes present to absent, absent to late, late back to present', () => {
    expect(nextMark('present')).toBe('absent')
    expect(nextMark('absent')).toBe('late')
    expect(nextMark('late')).toBe('present')
  })

  it('makes a child who is on vacation present: they came after all', () => {
    expect(nextMark('vacation')).toBe('present')
  })
})

describe('everyone is present until someone says otherwise', () => {
  it('counts a day nobody marked as present', () => {
    expect(effective(null)).toBe('present')
    const kids = [child('a'), child('b'), child('c', 'absent'), child('d', 'vacation')]
    expect(countMarks(kids, marksOf(kids))).toEqual({ present: 2, absent: 1, late: 0, vacation: 1 })
  })

  it('counts what the teacher changed', () => {
    const kids = [child('a'), child('b'), child('c')]
    const marks = { ...marksOf(kids), b: nextMark(effective(null)) }
    expect(countMarks(kids, marks)).toEqual({ present: 2, absent: 1, late: 0, vacation: 0 })
  })
})

describe('what has changed', () => {
  it('is nothing until a child is tapped', () => {
    const kids = [child('a'), child('b', 'absent')]
    expect(isChanged(kids, marksOf(kids))).toBe(false)
    expect(isChanged(kids, { ...marksOf(kids), a: 'absent' })).toBe(true)
  })

  it('sees a child put back as it was as no change', () => {
    const kids = [child('a')]
    expect(isChanged(kids, { a: 'absent' })).toBe(true)
    expect(isChanged(kids, { a: 'present' })).toBe(false)
  })
})

describe('what is saved', () => {
  it('is every child with the status shown, so one press records the whole group', () => {
    const kids = [child('a'), child('b'), child('c')]
    const marks = { ...marksOf(kids), b: 'absent' as const }
    expect(entriesToSave(kids, marks)).toEqual([
      { childId: 'a', status: 'present' },
      { childId: 'b', status: 'absent' },
      { childId: 'c', status: 'present' },
    ])
  })

  it('leaves out a child who is on vacation and still is', () => {
    const kids = [child('a'), child('v', 'vacation')]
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

  it('tells an empty group, one to mark, one marked and one changed since', () => {
    const marked = group('m', kids('a'), saved)
    expect(groupState(group('e', []), {})).toBe('empty')
    expect(groupState(group('t', kids('b')), marksOf(kids('b')))).toBe('todo')
    expect(groupState(marked, marksOf(marked.children))).toBe('done')
    expect(groupState(marked, { a: 'absent' })).toBe('changed')
  })

  it('opens the day on the first group still waiting, not on an empty or a marked one', () => {
    const groups = [group('e', []), group('m', kids('a'), saved), group('t', kids('b'))]
    const marks = marksOf(groups.flatMap((g) => g.children))
    expect(firstGroupToShow(groups, marks)).toBe('t')
    // all marked: the first one with children
    expect(firstGroupToShow(groups.slice(0, 2), marks)).toBe('m')
    expect(firstGroupToShow([], {})).toBeNull()
  })

  it('moves on to the next group waiting after a save, wrapping round to the start', () => {
    const groups = [group('a', kids('1')), group('b', kids('2'), saved), group('c', kids('3'))]
    const marks = marksOf(groups.flatMap((g) => g.children))
    expect(nextGroupToMark(groups, marks, 'a')).toBe('c')
    expect(nextGroupToMark(groups, marks, 'c')).toBe('a')
    // nothing else waiting: stay where we are
    expect(
      nextGroupToMark([group('a', kids('1')), group('b', kids('2'), saved)], marks, 'a')
    ).toBeNull()
  })

  it('counts the day in groups that have children', () => {
    const groups = [group('e', []), group('m', kids('a'), saved), group('t', kids('b'))]
    expect(dayProgress(groups, marksOf(groups.flatMap((g) => g.children)))).toEqual({
      done: 1,
      total: 2,
    })
  })
})
