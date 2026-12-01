import { describe, expect, it } from 'vitest'
import { coverCrop } from '@/lib/b2b/imageFit'

describe('coverCrop (fill a box without stretching)', () => {
  it('cuts the sides of a wide picture', () => {
    // 400x100 into a square box: keep the middle 100x100
    expect(coverCrop(400, 100, 100, 100)).toEqual({ x: 150, y: 0, width: 100, height: 100 })
  })

  it('cuts the top and bottom of a tall picture', () => {
    expect(coverCrop(100, 400, 100, 100)).toEqual({ x: 0, y: 150, width: 100, height: 100 })
  })

  it('keeps everything when the shape already matches', () => {
    expect(coverCrop(800, 400, 200, 100)).toEqual({ x: 0, y: 0, width: 800, height: 400 })
  })

  it('always keeps the shape of the box, so nothing is stretched', () => {
    const c = coverCrop(1234, 777, 300, 144)
    expect(c.width / c.height).toBeCloseTo(300 / 144, 6)
    expect(c.x).toBeGreaterThanOrEqual(0)
    expect(c.y).toBeGreaterThanOrEqual(0)
    expect(c.x + c.width).toBeLessThanOrEqual(1234 + 1e-9)
    expect(c.y + c.height).toBeLessThanOrEqual(777 + 1e-9)
  })

  it('does not divide by zero on an empty picture or box', () => {
    expect(coverCrop(0, 0, 100, 100)).toEqual({ x: 0, y: 0, width: 0, height: 0 })
    expect(coverCrop(100, 100, 0, 0)).toEqual({ x: 0, y: 0, width: 100, height: 100 })
  })
})
