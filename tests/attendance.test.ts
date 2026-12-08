import { describe, it, expect } from 'vitest'
import type { AttendanceChild } from '@/lib/b2b/api'
import {
  countMarks,
  effective,
  entriesToSave,
  isChanged,
  marksOf,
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
