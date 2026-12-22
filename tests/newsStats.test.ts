import { describe, expect, it } from 'vitest'

import ru from '@/messages/ru.json'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import { chipCount, monthStartIso, type OrgPostStats } from '@/lib/b2b/orgPosts'

const stats: OrgPostStats = {
  feed: {
    total: 12,
    thisMonth: 3,
    byType: { announcement: 5, activity_update: 4, child_update: 3 },
  },
  archive: { total: 9 },
}

describe('chipCount', () => {
  it('gives the total for "all" and the kind count for the others', () => {
    expect(chipCount(stats, 'all')).toBe(12)
    expect(chipCount(stats, 'announcement')).toBe(5)
    expect(chipCount(stats, 'activity_update')).toBe(4)
    expect(chipCount(stats, 'child_update')).toBe(3)
  })

  it('shows nothing until the numbers have arrived', () => {
    expect(chipCount(null, 'all')).toBeNull()
  })
})

describe('monthStartIso', () => {
  it('is the first moment of the viewer’s own month', () => {
    const start = new Date(monthStartIso(new Date(2026, 11, 22, 15, 30)))
    expect(start.getFullYear()).toBe(2026)
    expect(start.getMonth()).toBe(11)
    expect(start.getDate()).toBe(1)
    expect(start.getHours()).toBe(0)
  })
})

describe('the numbers over the feed have texts in every language', () => {
  it.each([
    ['ru', ru],
    ['en', en],
    ['ky', ky],
  ] as const)('%s', (_l, m) => {
    const news = m.b2b.pages.news as unknown as Record<string, string>
    for (const key of ['statsTotal', 'statsMonth', 'statsMonthNone', 'statsArchive']) {
      expect(news[key], key).toBeTruthy()
    }
  })
})
