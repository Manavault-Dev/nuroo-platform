import { describe, it, expect } from 'vitest'
import { looksBlank, posterMoments } from '@/lib/b2b/videoMeta'

/** RGBA pixels of one flat colour. */
const flat = (r: number, g: number, b: number, pixels = 576) =>
  Uint8ClampedArray.from({ length: pixels * 4 }, (_, i) => [r, g, b, 255][i % 4])

describe('looksBlank (a frame that was never decoded comes out black)', () => {
  it('is true for an all-black picture, which is what a canvas gives on Android Chrome', () => {
    expect(looksBlank(flat(0, 0, 0))).toBe(true)
  })

  it('is true for an empty picture', () => {
    expect(looksBlank(new Uint8ClampedArray(0))).toBe(true)
  })

  it('is false for a normal picture', () => {
    expect(looksBlank(flat(120, 90, 60))).toBe(false)
  })

  it('is false for a dark scene that still has something bright in it', () => {
    const pixels = flat(2, 2, 2)
    pixels.set([230, 230, 230, 255], 0) // one bright spot, e.g. a lamp in a dark room
    expect(looksBlank(pixels)).toBe(false)
  })

  it('is false for a bright picture', () => {
    expect(looksBlank(flat(255, 255, 255))).toBe(false)
  })
})

describe('posterMoments (where to look for a poster frame)', () => {
  it('starts a moment in, not at the very first frame', () => {
    expect(posterMoments(29)[0]).toBe(1)
  })

  it('stays inside a short clip and ends with the first frame as the last resort', () => {
    const moments = posterMoments(2)
    expect(moments[0]).toBeCloseTo(0.2, 5)
    expect(moments.every((t) => t >= 0 && t < 2)).toBe(true)
    expect(moments[moments.length - 1]).toBe(0)
  })

  it('does not break on a video whose length is unknown', () => {
    expect(posterMoments(0)).toEqual([0, 0, 0, 0, 0])
  })
})
