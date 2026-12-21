import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ChildSummary } from '@/lib/b2b/api/types/children'
import {
  EMPTY_FILTER,
  filterChildren,
  groupChoices,
  isFiltered,
  joinedRange,
  loadFilter,
  saveFilter,
  withoutJoinDate,
  type ChildFilter,
} from '@/lib/b2b/childrenFilter'

const morning = { id: 'o1:g1', name: 'Утро', color: '#f00' }
const evening = { id: 'o1:g2', name: 'Вечер', color: null }

const kid = (
  id: string,
  name: string,
  enrolledAt: string | null,
  groups: ChildSummary['groups'] = []
): ChildSummary => ({ id, name, enrolledAt, groups, completedTasksCount: 0 })

const TODAY = new Date(2026, 11, 21) // 21 Dec 2026

const children = [
  kid('1', 'Айлин', '2026-12-10', [morning]),
  kid('2', 'Бекзат', '2026-11-30', [morning, evening]),
  kid('3', 'Ёлка', '2026-09-01', [evening]),
  kid('4', 'Элина', '2025-12-31', []),
  kid('5', 'Данияр', null, [morning]),
]
const f = (over: Partial<ChildFilter>): ChildFilter => ({ ...EMPTY_FILTER, ...over })
const ids = (list: ChildSummary[]) => list.map((c) => c.id)

describe('children filter', () => {
  it('shows everyone by name when nothing is chosen', () => {
    expect(ids(filterChildren(children, EMPTY_FILTER, TODAY))).toEqual(['1', '2', '5', '3', '4'])
  })

  it('narrows to one group, and a child in two groups shows in both', () => {
    expect(ids(filterChildren(children, f({ group: 'o1:g1' }), TODAY))).toEqual(['1', '2', '5'])
    expect(ids(filterChildren(children, f({ group: 'o1:g2' }), TODAY))).toEqual(['2', '3'])
  })

  it('finds the children who are in no group', () => {
    expect(ids(filterChildren(children, f({ group: 'none' }), TODAY))).toEqual(['4'])
  })

  it('treats a child with no group list the same as in no group', () => {
    const bare = [{ id: 'x', name: 'Х', completedTasksCount: 0 } as ChildSummary]
    expect(filterChildren(bare, f({ group: 'none' }), TODAY)).toHaveLength(1)
    expect(filterChildren(bare, f({ group: 'o1:g1' }), TODAY)).toHaveLength(0)
  })

  it('this month means from the 1st to today', () => {
    expect(joinedRange({ joined: 'month', from: '', to: '' }, TODAY)).toEqual({
      from: '2026-12-01',
      to: '2026-12-21',
    })
    expect(ids(filterChildren(children, f({ joined: 'month' }), TODAY))).toEqual(['1'])
  })

  it('30 days counts today and the 29 before it', () => {
    expect(joinedRange({ joined: 'days30', from: '', to: '' }, TODAY).from).toBe('2026-11-22')
    expect(ids(filterChildren(children, f({ joined: 'days30' }), TODAY))).toEqual(['1', '2'])
  })

  it('this year starts on 1 January and leaves last year out', () => {
    expect(ids(filterChildren(children, f({ joined: 'year' }), TODAY))).toEqual(['1', '2', '3'])
  })

  it('a custom period includes both end days, and either end may be open', () => {
    const both = f({ joined: 'custom', from: '2026-09-01', to: '2026-11-30' })
    expect(ids(filterChildren(children, both, TODAY))).toEqual(['2', '3'])
    expect(
      ids(filterChildren(children, f({ joined: 'custom', from: '2026-11-30' }), TODAY))
    ).toEqual(['1', '2'])
    expect(ids(filterChildren(children, f({ joined: 'custom', to: '2025-12-31' }), TODAY))).toEqual(
      ['4']
    )
  })

  it('a custom period with nothing typed yet does not hide anyone', () => {
    expect(filterChildren(children, f({ joined: 'custom' }), TODAY)).toHaveLength(5)
    expect(isFiltered(f({ joined: 'custom' }))).toBe(false)
  })

  it('leaves out a child with no known day once a period is chosen, and counts them', () => {
    expect(ids(filterChildren(children, f({ joined: 'year' }), TODAY))).not.toContain('5')
    expect(withoutJoinDate(children)).toBe(1)
  })

  it('combines group, period and name', () => {
    const out = filterChildren(
      children,
      f({ group: 'o1:g1', joined: 'days30', query: 'бек' }),
      TODAY
    )
    expect(ids(out)).toEqual(['2'])
  })

  it('searches a name without caring for case or ё/е', () => {
    expect(ids(filterChildren(children, f({ query: 'ЕЛКА' }), TODAY))).toEqual(['3'])
    expect(ids(filterChildren(children, f({ query: '  айл ' }), TODAY))).toEqual(['1'])
  })

  it('orders by newest or oldest, children with no day last either way', () => {
    expect(ids(filterChildren(children, f({ sort: 'newest' }), TODAY))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ])
    expect(ids(filterChildren(children, f({ sort: 'oldest' }), TODAY))).toEqual([
      '4',
      '3',
      '2',
      '1',
      '5',
    ])
  })

  it('does not change the list it was given', () => {
    const copy = [...children]
    filterChildren(children, f({ sort: 'newest' }), TODAY)
    expect(children).toEqual(copy)
  })

  it('counts the groups, biggest first, and the children in none', () => {
    const { groups, none } = groupChoices(children)
    expect(groups.map((g) => [g.name, g.count])).toEqual([
      ['Утро', 3],
      ['Вечер', 2],
    ])
    expect(none).toBe(1)
  })

  it('knows whether anything is set', () => {
    expect(isFiltered(EMPTY_FILTER)).toBe(false)
    expect(isFiltered(f({ group: 'none' }))).toBe(true)
    expect(isFiltered(f({ sort: 'newest' }))).toBe(true)
    expect(isFiltered(f({ query: '  ' }))).toBe(false)
  })
})

describe('remembering the filter', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    })
  })

  it('brings back what was left on, per organization', () => {
    const chosen = f({ group: 'o1:g1', joined: 'custom', from: '2026-09-01', sort: 'newest' })
    saveFilter('org1', chosen)
    expect(loadFilter('org1')).toEqual(chosen)
    expect(loadFilter('org2')).toEqual(EMPTY_FILTER)
  })

  it('forgets it once the filter is cleared', () => {
    saveFilter('org1', f({ group: 'none' }))
    saveFilter('org1', EMPTY_FILTER)
    expect(window.sessionStorage.getItem('nuroo.children.filter.org1')).toBeNull()
  })

  it('ignores damaged saved data', () => {
    window.sessionStorage.setItem(
      'nuroo.children.filter.org1',
      '{"joined":"forever","from":"x","sort":1}'
    )
    expect(loadFilter('org1')).toEqual(EMPTY_FILTER)
    window.sessionStorage.setItem('nuroo.children.filter.org1', 'not json')
    expect(loadFilter('org1')).toEqual(EMPTY_FILTER)
  })
})
