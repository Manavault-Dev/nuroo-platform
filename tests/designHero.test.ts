import { describe, expect, it } from 'vitest'

import { passProgress, revealProgress } from '@/components/landing/design/motion'

describe('the scroll animations', () => {
  const block = { top: 2000, viewport: 800, range: 260, maxScroll: 5000 }

  it('runs from the moment a block meets the bottom of the screen', () => {
    const at = (scrollY: number) => revealProgress({ ...block, scrollY })
    expect([0, 1200, 1330, 1460, 3000].map(at)).toEqual([0, 0, 0.5, 1, 1])
    expect(revealProgress({ ...block, delay: 40, scrollY: 1240 })).toBe(0)
  })

  it('never leaves the end of a page half faded', () => {
    expect(revealProgress({ ...block, maxScroll: 1300, scrollY: 1300 })).toBe(1)
    expect(revealProgress({ ...block, maxScroll: 1100, scrollY: 1100 })).toBe(1)
  })

  it('follows a picture across the whole screen', () => {
    const at = (scrollY: number) => passProgress({ top: 2000, height: 400, viewport: 800, scrollY })
    expect([1200, 1800, 2400].map(at)).toEqual([0, 0.5, 1])
  })
})
