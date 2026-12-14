import { describe, expect, it } from 'vitest'

import { inviteDate, parentAccessState } from '../lib/b2b/parentAccess'

describe('parentAccessState', () => {
  it.each([
    [null, 'none'],
    [{ status: 'pending' }, 'invited'],
    [{ status: 'pending_review' }, 'review'],
    [{ status: 'claimed' }, 'none'],
  ])('%o is %s', (invite, state) => {
    expect(parentAccessState(invite)).toBe(state)
  })
})

describe('inviteDate', () => {
  it('reads a Firestore timestamp', () => {
    expect(inviteDate({ _seconds: 0, _nanoseconds: 0 })).toEqual(new Date(0))
  })

  it('gives nothing when there is no date', () => {
    expect(inviteDate(undefined)).toBeNull()
  })
})
