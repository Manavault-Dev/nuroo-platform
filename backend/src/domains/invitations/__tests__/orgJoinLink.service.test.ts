import { describe, it, expect } from 'vitest'

import {
  buildJoinLinkUrl,
  decideJoin,
  generateJoinCode,
  isPlausibleChildDob,
  nameTokens,
  namesCompatible,
  normalizeDob,
  normalizeJoinCode,
  sameNameWords,
  type RosterChild,
} from '../orgJoinLink.service.js'

const child = (over: Partial<RosterChild> & { id: string; name: string }): RosterChild => ({
  dateOfBirth: null,
  connected: false,
  ...over,
})

describe('join code', () => {
  it('is 10 readable characters without look-alikes', () => {
    for (let i = 0; i < 50; i++) {
      expect(generateJoinCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/)
    }
  })

  it('is different each time', () => {
    expect(new Set(Array.from({ length: 30 }, generateJoinCode)).size).toBe(30)
  })

  it('is read case-insensitively and builds the share link', () => {
    expect(normalizeJoinCode('  ab12cd ')).toBe('AB12CD')
    expect(buildJoinLinkUrl('AB12CD')).toBe('https://usenuroo.com/join/org/AB12CD')
  })
})

describe('names', () => {
  it('splits into lowercase words and treats ё as е', () => {
    expect(nameTokens('  Ёжик-Иванов  Алёша ')).toEqual(['ежик', 'иванов', 'алеша'])
  })

  it('ignores word order and case', () => {
    expect(sameNameWords('Иванов Иван', 'иван ИВАНОВ')).toBe(true)
    expect(namesCompatible('Бекова Айдана', 'Айдана Бекова')).toBe(true)
  })

  it('lets a first name fit a full name, in both directions', () => {
    expect(namesCompatible('Айдана', 'Айдана Бекова')).toBe(true)
    expect(namesCompatible('Айдана Бекова', 'Айдана')).toBe(true)
  })

  it('does not match different people or empty names', () => {
    expect(namesCompatible('Айдана Бекова', 'Айдана Омурова')).toBe(false)
    expect(namesCompatible('Али', 'Алина')).toBe(false)
    expect(namesCompatible('', 'Али')).toBe(false)
    expect(sameNameWords('Айдана', 'Айдана Бекова')).toBe(false)
  })
})

describe('normalizeDob', () => {
  it.each([
    ['2018-05-04', '2018-05-04'],
    ['2018-5-4', '2018-05-04'],
    ['04.05.2018', '2018-05-04'],
    ['4/5/2018', '2018-05-04'],
    [' 2018-05-04 ', '2018-05-04'],
  ])('reads %s', (input, expected) => {
    expect(normalizeDob(input)).toBe(expected)
  })

  it.each(['', 'вчера', '2018-02-30', '31.04.2018', '2018-13-01', null, undefined, 20180504])(
    'rejects %s',
    (input) => {
      expect(normalizeDob(input)).toBeNull()
    }
  )
})

describe('isPlausibleChildDob', () => {
  const now = new Date('2026-11-30T12:00:00Z')

  it('accepts today and recent years', () => {
    expect(isPlausibleChildDob('2026-11-30', now)).toBe(true)
    expect(isPlausibleChildDob('2019-03-01', now)).toBe(true)
  })

  it('rejects the future and people over 25', () => {
    expect(isPlausibleChildDob('2026-12-01', now)).toBe(false)
    expect(isPlausibleChildDob('1990-01-01', now)).toBe(false)
    expect(isPlausibleChildDob('not a date', now)).toBe(false)
  })
})

describe('decideJoin', () => {
  const input = { firstName: 'Айдана', lastName: 'Бекова', dateOfBirth: '2018-05-04' }

  it('creates a new child when the organization has nobody like that', () => {
    expect(decideJoin([], input, false)).toEqual({ action: 'create' })
    expect(
      decideJoin(
        [child({ id: 'x', name: 'Тимур Омуров', dateOfBirth: '2018-05-04' })],
        input,
        false
      )
    ).toEqual({ action: 'create' })
  })

  it('links the child the organization already added when name and date of birth agree', () => {
    const roster = [child({ id: 'c1', name: 'Бекова Айдана', dateOfBirth: '2018-05-04' })]

    expect(decideJoin(roster, input, false)).toEqual({
      action: 'link',
      childId: 'c1',
      fillDateOfBirth: false,
    })
  })

  it('accepts a first-name-only roster entry when the date of birth agrees', () => {
    const roster = [child({ id: 'c1', name: 'Айдана', dateOfBirth: '2018-05-04' })]

    expect(decideJoin(roster, input, false)).toMatchObject({ action: 'link', childId: 'c1' })
  })

  it('does not link a same-name child with a different date of birth — that is another child', () => {
    const roster = [child({ id: 'c1', name: 'Айдана Бекова', dateOfBirth: '2019-01-01' })]

    expect(decideJoin(roster, input, false)).toEqual({ action: 'create' })
  })

  it('links by exact name when the organization recorded no date of birth, and fills it in', () => {
    const roster = [child({ id: 'c1', name: 'Айдана Бекова', dateOfBirth: null })]

    expect(decideJoin(roster, input, false)).toEqual({
      action: 'link',
      childId: 'c1',
      fillDateOfBirth: true,
    })
  })

  it('does not guess from a bare first name when there is no date of birth on file', () => {
    const roster = [child({ id: 'c1', name: 'Айдана', dateOfBirth: null })]

    expect(decideJoin(roster, input, false)).toEqual({ action: 'create' })
  })

  it('sends it to a person when two children fit, instead of guessing', () => {
    const roster = [
      child({ id: 'c1', name: 'Айдана Бекова', dateOfBirth: '2018-05-04' }),
      child({ id: 'c2', name: 'Бекова Айдана', dateOfBirth: '2018-05-04' }),
    ]

    expect(decideJoin(roster, input, false)).toEqual({
      action: 'request',
      reason: 'ambiguous_match',
      suggestedChildId: null,
    })
    const unknownDob = [
      child({ id: 'c1', name: 'Айдана Бекова' }),
      child({ id: 'c2', name: 'Айдана Бекова' }),
    ]
    expect(decideJoin(unknownDob, input, false)).toMatchObject({ reason: 'ambiguous_match' })
  })

  it('flags a child who already has a parent (maybe the other parent) rather than duplicating it', () => {
    const roster = [
      child({ id: 'c1', name: 'Айдана Бекова', dateOfBirth: '2018-05-04', connected: true }),
    ]

    expect(decideJoin(roster, input, false)).toEqual({
      action: 'request',
      reason: 'already_connected',
      suggestedChildId: null,
    })
  })

  it('prefers a free matching child over a connected twin', () => {
    const roster = [
      child({ id: 'taken', name: 'Айдана Бекова', dateOfBirth: '2018-05-04', connected: true }),
      child({ id: 'free', name: 'Айдана Бекова', dateOfBirth: '2018-05-04' }),
    ]

    expect(decideJoin(roster, input, false)).toMatchObject({ action: 'link', childId: 'free' })
  })

  describe('when the organization confirms every parent by hand', () => {
    it('always asks, and suggests the matching child when there is one', () => {
      const roster = [child({ id: 'c1', name: 'Айдана Бекова', dateOfBirth: '2018-05-04' })]

      expect(decideJoin(roster, input, true)).toEqual({
        action: 'request',
        reason: 'approval_required',
        suggestedChildId: 'c1',
      })
      expect(decideJoin([], input, true)).toEqual({
        action: 'request',
        reason: 'approval_required',
        suggestedChildId: null,
      })
    })
  })
})
