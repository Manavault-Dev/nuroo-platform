/**
 * What the cabinet tells a centre about online booking and its marketplace profile:
 * which prerequisites are missing and where to fix each one.
 *
 * Pure, so who sees what is unit-tested. The server decides the facts
 * (`GET /orgs/:orgId/booking-setup`); this only turns them into a short to-do list.
 */

export type SetupBlockerId =
  | 'noActiveSpecialist'
  | 'noService'
  | 'serviceOwnersRemoved'
  | 'noSchedule'
  | 'scheduleOwnersRemoved'
  | 'noOpenSlot'

export interface BookingSetup {
  isBookable: boolean
  blockers: SetupBlockerId[]
  team: { activeSpecialists: number; removedWithSetup: number }
  services: { active: number; usable: number; ownedByRemoved: number }
  schedule: { usable: number; ownedByRemoved: number; hasOpenSlot: boolean }
  marketplace: { isPublic: boolean; missing: string[] }
  specialistProfiles: { complete: number; gaps: { id: string; missing: string[] }[] }
  completionPercent: number
}

export type SetupItemId =
  | SetupBlockerId
  | 'notPublic'
  | 'orgProfile'
  | 'specialistProfiles'
  | 'myProfile'

export interface SetupItem {
  id: SetupItemId
  /** how many (services of removed people, missing fields, specialists to fill in) */
  count: number
  /** missing field names, for the items that list them */
  fields: string[]
  href: string
  /** a blocker keeps booking switched off; a todo only makes the centre easier to find */
  kind: 'blocker' | 'todo'
}

const withParams = (path: string, orgId: string, extra: Record<string, string> = {}): string => {
  const params = new URLSearchParams({ orgId, ...extra })
  return `${path}?${params.toString()}`
}

export function setupItems(input: {
  setup: BookingSetup
  role: 'admin' | 'specialist'
  orgId: string
  uid: string | null | undefined
}): SetupItem[] {
  const { setup, role, orgId, uid } = input
  const items: SetupItem[] = []

  if (role === 'admin') {
    const hrefs: Record<SetupBlockerId, string> = {
      noActiveSpecialist: withParams('/b2b/team', orgId),
      noService: withParams('/b2b/bookings', orgId, { tab: 'services' }),
      serviceOwnersRemoved: withParams('/b2b/bookings', orgId, { tab: 'services' }),
      noSchedule: withParams('/b2b/bookings', orgId, { tab: 'schedule' }),
      scheduleOwnersRemoved: withParams('/b2b/bookings', orgId, { tab: 'schedule' }),
      noOpenSlot: withParams('/b2b/bookings', orgId, { tab: 'schedule' }),
    }
    for (const id of setup.blockers) {
      const count =
        id === 'serviceOwnersRemoved'
          ? setup.services.ownedByRemoved
          : id === 'scheduleOwnersRemoved'
            ? setup.schedule.ownedByRemoved
            : 0
      items.push({ id, count, fields: [], href: hrefs[id], kind: 'blocker' })
    }
    const organization = withParams('/b2b/organization', orgId)
    if (!setup.marketplace.isPublic) {
      items.push({ id: 'notPublic', count: 0, fields: [], href: organization, kind: 'todo' })
    }
    if (setup.marketplace.missing.length > 0) {
      items.push({
        id: 'orgProfile',
        count: setup.marketplace.missing.length,
        fields: setup.marketplace.missing,
        href: organization,
        kind: 'todo',
      })
    }
    if (setup.specialistProfiles.gaps.length > 0) {
      items.push({
        id: 'specialistProfiles',
        count: setup.specialistProfiles.gaps.length,
        fields: [],
        href: withParams('/b2b/team', orgId),
        kind: 'todo',
      })
    }
    return items
  }

  // A specialist can only fix their own profile.
  const mine = uid ? setup.specialistProfiles.gaps.find((g) => g.id === uid) : undefined
  if (mine) {
    items.push({
      id: 'myProfile',
      count: mine.missing.length,
      fields: mine.missing,
      href: withParams('/b2b/settings', orgId),
      kind: 'todo',
    })
  }
  return items
}
