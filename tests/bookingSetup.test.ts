import { describe, it, expect } from 'vitest'
import { setupItems, type BookingSetup } from '@/lib/b2b/bookingSetup'

const base: BookingSetup = {
  isBookable: true,
  blockers: [],
  team: { activeSpecialists: 2, removedWithSetup: 0 },
  services: { active: 2, usable: 2, ownedByRemoved: 0 },
  schedule: { usable: 2, ownedByRemoved: 0, hasOpenSlot: true },
  marketplace: { isPublic: true, missing: [] },
  specialistProfiles: { complete: 2, gaps: [] },
  completionPercent: 100,
}

describe('setupItems', () => {
  it('has nothing to say when everything is set up', () => {
    expect(setupItems({ setup: base, role: 'admin', orgId: 'o1', uid: 'u1' })).toEqual([])
  })

  it('tells an admin that services belong to removed people, with a link to fix it', () => {
    const items = setupItems({
      setup: {
        ...base,
        isBookable: false,
        blockers: ['serviceOwnersRemoved', 'scheduleOwnersRemoved'],
        services: { active: 4, usable: 0, ownedByRemoved: 4 },
        schedule: { usable: 0, ownedByRemoved: 2, hasOpenSlot: false },
      },
      role: 'admin',
      orgId: 'o1',
      uid: 'u1',
    })
    expect(items.map((i) => [i.id, i.count, i.kind])).toEqual([
      ['serviceOwnersRemoved', 4, 'blocker'],
      ['scheduleOwnersRemoved', 2, 'blocker'],
    ])
    expect(items[0].href).toBe('/b2b/bookings?orgId=o1&tab=services')
    expect(items[1].href).toBe('/b2b/bookings?orgId=o1&tab=schedule')
  })

  it('adds profile to-dos for the centre and its specialists after the blockers', () => {
    const items = setupItems({
      setup: {
        ...base,
        isBookable: false,
        blockers: ['noService'],
        marketplace: { isPublic: false, missing: ['description', 'logo'] },
        specialistProfiles: {
          complete: 0,
          gaps: [
            { id: 'a', missing: ['profile'] },
            { id: 'b', missing: ['bio'] },
          ],
        },
      },
      role: 'admin',
      orgId: 'o1',
      uid: 'u1',
    })
    expect(items.map((i) => i.id)).toEqual([
      'noService',
      'notPublic',
      'orgProfile',
      'specialistProfiles',
    ])
    expect(items[2].fields).toEqual(['description', 'logo'])
    expect(items[3].count).toBe(2)
    expect(items[3].kind).toBe('todo')
  })

  it('shows a specialist only their own profile gaps', () => {
    const setup: BookingSetup = {
      ...base,
      blockers: ['noService'],
      marketplace: { isPublic: false, missing: ['logo'] },
      specialistProfiles: {
        complete: 0,
        gaps: [
          { id: 'a', missing: ['bio', 'avatar'] },
          { id: 'b', missing: ['profile'] },
        ],
      },
    }
    const mine = setupItems({ setup, role: 'specialist', orgId: 'o1', uid: 'a' })
    expect(mine).toEqual([
      {
        id: 'myProfile',
        count: 2,
        fields: ['bio', 'avatar'],
        href: '/b2b/settings?orgId=o1',
        kind: 'todo',
      },
    ])
    expect(setupItems({ setup, role: 'specialist', orgId: 'o1', uid: 'c' })).toEqual([])
  })
})
