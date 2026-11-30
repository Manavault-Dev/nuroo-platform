import { describe, it, expect, vi } from 'vitest'
import { SIDEBAR_PINNED_KEY, isRailExpanded, readPinned, writePinned } from '@/lib/b2b/sidebarRail'

describe('the menu rail', () => {
  it('is a rail of icons until something opens it', () => {
    expect(isRailExpanded({ pinned: false, hovering: false, focused: false })).toBe(false)
  })

  it('opens for the pointer, for keyboard focus, or when pinned', () => {
    expect(isRailExpanded({ pinned: false, hovering: true, focused: false })).toBe(true)
    expect(isRailExpanded({ pinned: false, hovering: false, focused: true })).toBe(true)
    expect(isRailExpanded({ pinned: true, hovering: false, focused: false })).toBe(true)
  })
})

describe('remembering the choice', () => {
  const store = (initial?: string) => {
    const data = new Map<string, string>(
      initial === undefined ? [] : [[SIDEBAR_PINNED_KEY, initial]]
    )
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      data,
    }
  }

  it('starts as a rail for someone who never chose', () => {
    expect(readPinned(store())).toBe(false)
  })

  it('brings back what they chose', () => {
    expect(readPinned(store('1'))).toBe(true)
    expect(readPinned(store('0'))).toBe(false)
  })

  it('ignores a stored value it does not understand', () => {
    expect(readPinned(store('banana'))).toBe(false)
  })

  it('saves the choice', () => {
    const s = store()
    writePinned(s, true)
    expect(s.data.get(SIDEBAR_PINNED_KEY)).toBe('1')
    writePinned(s, false)
    expect(s.data.get(SIDEBAR_PINNED_KEY)).toBe('0')
  })

  it('works when storage is blocked (private window)', () => {
    const blocked = {
      getItem: vi.fn(() => {
        throw new Error('denied')
      }),
      setItem: vi.fn(() => {
        throw new Error('denied')
      }),
    }
    expect(readPinned(blocked)).toBe(false)
    expect(() => writePinned(blocked, true)).not.toThrow()
    expect(readPinned(null)).toBe(false)
    expect(() => writePinned(undefined, true)).not.toThrow()
  })
})
