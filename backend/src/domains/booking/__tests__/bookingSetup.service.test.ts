import { describe, it, expect } from 'vitest'
import { evaluateBookingSetup, orgProfileGaps } from '../bookingSetup.service.js'

const fullOrg = {
  description: 'Центр развития',
  city: 'Бишкек',
  address: 'ул. Ленина 1',
  contactPhone: '+996555000000',
  logoUrl: 'https://x/logo.png',
  categories: ['speech'],
  isPublicMarketplaceEnabled: true,
}
const fullProfile = {
  fullName: 'Айгуль',
  specialization: 'Логопед',
  bio: 'Опыт 5 лет',
  avatarUrl: 'https://x/a.png',
}

describe('evaluateBookingSetup', () => {
  it('is bookable when an active specialist has a service, a schedule and an open slot', () => {
    const r = evaluateBookingSetup({
      org: fullOrg,
      members: [{ id: 'a' }],
      services: [{ specialistId: 'a', isActive: true }],
      scheduleOwnerIds: ['a'],
      profiles: { a: fullProfile },
      hasOpenSlot: true,
    })
    expect(r.isBookable).toBe(true)
    expect(r.blockers).toEqual([])
    expect(r.completionPercent).toBe(100)
  })

  it('blames removed owners, not "nothing set up", when services and schedules belong to inactive members', () => {
    const r = evaluateBookingSetup({
      org: fullOrg,
      members: [
        { id: 'old', status: 'inactive' },
        { id: 'new', status: 'active' },
      ],
      services: [{ specialistId: 'old', isActive: true }],
      scheduleOwnerIds: ['old'],
      profiles: { new: fullProfile },
      hasOpenSlot: false,
    })
    expect(r.blockers).toEqual(['serviceOwnersRemoved', 'scheduleOwnersRemoved'])
    expect(r.services).toEqual({ active: 1, usable: 0, ownedByRemoved: 1 })
    expect(r.team.removedWithSetup).toBe(1)
  })

  it('reports nothing set up at all', () => {
    const r = evaluateBookingSetup({
      org: fullOrg,
      members: [{ id: 'a' }],
      services: [],
      scheduleOwnerIds: [],
      profiles: { a: fullProfile },
      hasOpenSlot: false,
    })
    expect(r.blockers).toEqual(['noService', 'noSchedule'])
  })

  it('ignores deactivated services', () => {
    const r = evaluateBookingSetup({
      org: fullOrg,
      members: [{ id: 'a' }],
      services: [{ specialistId: 'a', isActive: false }],
      scheduleOwnerIds: ['a'],
      profiles: { a: fullProfile },
      hasOpenSlot: false,
    })
    expect(r.blockers).toEqual(['noService'])
  })

  it('asks about open slots only once service and schedule are in place', () => {
    const r = evaluateBookingSetup({
      org: fullOrg,
      members: [{ id: 'a' }],
      services: [{ specialistId: 'a', isActive: true }],
      scheduleOwnerIds: ['a'],
      profiles: { a: fullProfile },
      hasOpenSlot: false,
    })
    expect(r.blockers).toEqual(['noOpenSlot'])
  })

  it('has no active specialist when everyone is removed', () => {
    const r = evaluateBookingSetup({
      org: fullOrg,
      members: [{ id: 'a', status: 'inactive' }],
      services: [],
      scheduleOwnerIds: [],
      profiles: {},
      hasOpenSlot: false,
    })
    expect(r.blockers[0]).toBe('noActiveSpecialist')
  })

  it('lists what is missing from the centre and specialist profiles', () => {
    const r = evaluateBookingSetup({
      org: { name: 'x', isPublicMarketplaceEnabled: false } as never,
      members: [{ id: 'a' }, { id: 'b' }],
      services: [],
      scheduleOwnerIds: [],
      profiles: { a: { fullName: 'Айгуль', specialization: 'Логопед' }, b: null },
      hasOpenSlot: false,
    })
    expect(r.marketplace.isPublic).toBe(false)
    expect(r.marketplace.missing).toEqual([
      'description',
      'city',
      'address',
      'contact',
      'logo',
      'categories',
    ])
    expect(r.specialistProfiles.gaps).toEqual([
      { id: 'a', missing: ['bio', 'avatar'] },
      { id: 'b', missing: ['profile'] },
    ])
    expect(r.specialistProfiles.complete).toBe(0)
    expect(r.completionPercent).toBeLessThan(40)
  })

  it('accepts a WhatsApp number as the contact', () => {
    expect(orgProfileGaps({ ...fullOrg, contactPhone: null, whatsappNumber: '+996' })).toEqual([])
  })
})
