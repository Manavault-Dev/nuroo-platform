import { describe, it, expect } from 'vitest'

import {
  archiveStateOf,
  chargesAfterLeaving,
  isStaffArchived,
  parentToRestore,
  parseArchiveInput,
  planStartOnReturn,
} from '../childArchive.js'

const TODAY = '2026-12-07'

describe('what an administrator sends to archive a child', () => {
  it('takes a reason, the last day and a note', () => {
    const r = parseArchiveInput(
      { reason: 'graduated', leftOn: '2026-11-30', note: '  в школу  ' },
      TODAY
    )
    expect(r).toEqual({
      ok: true,
      value: { reason: 'graduated', leftOn: '2026-11-30', note: 'в школу' },
    })
  })

  it('keeps no empty note', () => {
    const r = parseArchiveInput({ reason: 'stopped', leftOn: TODAY, note: '   ' }, TODAY)
    expect('value' in r && r.value.note).toBe(null)
  })

  it('refuses an unknown reason or extra fields', () => {
    expect(parseArchiveInput({ reason: 'expelled', leftOn: TODAY }, TODAY)).toMatchObject({
      code: 'INVALID_ARCHIVE',
    })
    expect(
      parseArchiveInput({ reason: 'other', leftOn: TODAY, assigned: true }, TODAY)
    ).toMatchObject({ code: 'INVALID_ARCHIVE' })
  })

  it('refuses a day that does not exist', () => {
    expect(parseArchiveInput({ reason: 'other', leftOn: '2026-02-30' }, TODAY)).toMatchObject({
      code: 'INVALID_DATE',
    })
  })

  it('refuses a day still to come', () => {
    expect(parseArchiveInput({ reason: 'other', leftOn: '2026-12-08' }, TODAY)).toMatchObject({
      code: 'FUTURE_DATE',
    })
  })
})

describe('what the archive shows about a child', () => {
  const ts = (iso: string) => ({ toDate: () => new Date(iso) })

  it('is nothing for a child on the roster', () => {
    expect(archiveStateOf({ assigned: true })).toBeNull()
    expect(archiveStateOf({})).toBeNull()
  })

  it('is the reason and day given when archived', () => {
    expect(
      archiveStateOf({
        assigned: false,
        archived: {
          reason: 'transferred',
          leftOn: '2026-10-15',
          note: 'другой город',
          at: ts('2026-10-16T09:00:00Z'),
          by: 'admin1',
        },
      })
    ).toEqual({
      reason: 'transferred',
      leftOn: '2026-10-15',
      note: 'другой город',
      archivedAt: '2026-10-16T09:00:00.000Z',
      archivedBy: 'admin1',
    })
  })

  it('is "unknown" for a child removed before the archive existed', () => {
    expect(
      archiveStateOf({ assigned: false, removedAt: ts('2026-09-01T10:00:00Z'), removedBy: 'a' })
    ).toMatchObject({ reason: 'unknown', leftOn: '2026-09-01', archivedBy: 'a' })
  })

  it('is "parent left" for a child whose parent disconnected', () => {
    expect(
      archiveStateOf({ assigned: false, disconnectedAt: ts('2026-08-05T10:00:00Z') })
    ).toMatchObject({ reason: 'parent_left', leftOn: '2026-08-05', archivedBy: null })
  })
})

describe('who an invitation may not bring back', () => {
  it('is a child put away by the centre', () => {
    expect(isStaffArchived({ assigned: false, archived: { reason: 'other' } })).toBe(true)
    expect(isStaffArchived({ assigned: false, removedAt: {} })).toBe(true)
  })

  it('is not a child whose parent left, nor one on the roster', () => {
    expect(isStaffArchived({ assigned: false, disconnectedAt: {} })).toBe(false)
    expect(isStaffArchived({ assigned: true, archived: {} })).toBe(false)
  })
})

describe('the parent restoring reconnects', () => {
  it('is the one kept when archiving', () => {
    expect(parentToRestore({ archived: { parentUserId: 'p1' }, previousParentUserId: 'p0' })).toBe(
      'p1'
    )
    expect(parentToRestore({ archived: { parentUserId: null } })).toBeNull()
  })

  it('is the previous parent of a child removed before the archive', () => {
    expect(parentToRestore({ removedAt: {}, previousParentUserId: 'p0' })).toBe('p0')
  })

  it('is nobody when the parent left on their own', () => {
    expect(parentToRestore({ disconnectedAt: {}, previousParentUserId: 'p0' })).toBeNull()
  })
})

describe('the charges taken back on leaving', () => {
  const charges = [
    { id: 'fee_c1_2026-11', status: 'overdue', amount: 100 },
    { id: 'fee_c1_2026-12', status: 'pending', amount: 100 },
    { id: 'fee_c1_2027-01', status: 'upcoming', amount: 100 },
    { id: 'fee_c1_2027-02', status: 'pending', amount: 100, paidAmount: 40 },
    { id: 'fee_c1_2027-03', status: 'paid', amount: 100 },
    { id: 'fee_c2_2027-01', status: 'pending', amount: 100 },
    { id: 'inv_manual', status: 'pending', amount: 100 },
  ]

  it('are the plan months after the one the child left in, with nothing paid', () => {
    expect(chargesAfterLeaving(charges, 'c1', '2026-11-20').map((c) => c.id)).toEqual([
      'fee_c1_2026-12',
      'fee_c1_2027-01',
    ])
  })
})

describe('the plan on return', () => {
  it('starts from the month the child came back', () => {
    expect(planStartOnReturn('2026-01', '2026-12')).toBe('2026-12')
  })

  it('keeps a start still ahead', () => {
    expect(planStartOnReturn('2027-02', '2026-12')).toBe('2027-02')
  })
})
