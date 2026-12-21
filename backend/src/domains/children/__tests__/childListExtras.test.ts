import { describe, expect, it, vi } from 'vitest'

vi.mock('../../finance/attendanceBoard.js', () => ({ loadGroups: vi.fn() }))

import { loadGroups } from '../../finance/attendanceBoard.js'
import { dayOfStored, enrolledOn, groupsByChild, loadChildGroups } from '../childListExtras.js'

const group = (id: string, ownerId: string, childIds: string[], name = id) => ({
  id,
  name,
  color: '#fff',
  ownerId,
  ownerName: null,
  childIds,
})

describe('the day a child joined', () => {
  it('reads text, timestamps and dates, and rejects anything else', () => {
    expect(dayOfStored('2026-09-01')).toBe('2026-09-01')
    expect(dayOfStored('2026-09-01T08:30:00.000Z')).toBe('2026-09-01')
    expect(dayOfStored({ toDate: () => new Date('2026-10-05T10:00:00Z') })).toBe('2026-10-05')
    expect(dayOfStored(new Date('2026-10-05T10:00:00Z'))).toBe('2026-10-05')
    expect(dayOfStored('01.09.2026')).toBeNull()
    expect(dayOfStored('2026-13-45')).toBeNull()
    expect(dayOfStored('')).toBeNull()
    expect(dayOfStored(undefined)).toBeNull()
    expect(dayOfStored(12345)).toBeNull()
  })

  it('takes the admission date the centre wrote, else the day the child was added', () => {
    const added = { toDate: () => new Date('2026-11-20T09:00:00Z') }
    expect(enrolledOn('2026-09-01', added)).toBe('2026-09-01')
    expect(enrolledOn(undefined, added)).toBe('2026-11-20')
    expect(enrolledOn('not a date', added)).toBe('2026-11-20')
    expect(enrolledOn(undefined, undefined)).toBeNull()
  })
})

describe('the groups of each child', () => {
  it('lists every group a child is in, once each, and leaves out children in none', () => {
    const map = groupsByChild([
      group('g1', 'o1', ['a', 'b', 'a'], 'Утро'),
      group('g2', 'o2', ['a'], 'Вечер'),
    ])
    expect(map.get('a')).toEqual([
      { id: 'o1:g1', name: 'Утро', color: '#fff' },
      { id: 'o2:g2', name: 'Вечер', color: '#fff' },
    ])
    expect(map.get('b')).toEqual([{ id: 'o1:g1', name: 'Утро', color: '#fff' }])
    expect(map.has('c')).toBe(false)
  })

  it('keeps two groups with the same id of different owners apart', () => {
    const map = groupsByChild([group('g', 'o1', ['a']), group('g', 'o2', ['b'])])
    expect(map.get('a')![0].id).not.toBe(map.get('b')![0].id)
  })

  it('does not take the list down when the groups cannot be read', async () => {
    vi.mocked(loadGroups).mockRejectedValueOnce(new Error('index missing'))
    const onError = vi.fn()
    const map = await loadChildGroups({} as never, 'org', onError)
    expect(map.size).toBe(0)
    expect(onError).toHaveBeenCalledOnce()
  })

  it('reads the groups of the centre', async () => {
    vi.mocked(loadGroups).mockResolvedValueOnce([group('g1', 'o1', ['a'], 'Утро')])
    const map = await loadChildGroups({} as never, 'org', vi.fn())
    expect(map.get('a')?.[0].name).toBe('Утро')
  })
})
