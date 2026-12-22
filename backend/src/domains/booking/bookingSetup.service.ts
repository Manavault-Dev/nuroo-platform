/**
 * Why an organization does (not) show up for online booking, in plain facts.
 *
 * The public readiness check only answers yes/no. A centre needs to know what to fix, so this
 * returns every reason separately. It also tells apart "nothing was ever set up" from "it was set
 * up, but for a person who has since been removed from the team": services and schedules belong
 * to a team member, and when that member goes inactive they silently stop counting.
 *
 * Pure: the route loads the documents, this decides. That keeps the rules unit-testable.
 */

export type SetupBlockerId =
  | 'noActiveSpecialist'
  | 'noService'
  | 'serviceOwnersRemoved'
  | 'noSchedule'
  | 'scheduleOwnersRemoved'
  | 'noOpenSlot'

export type OrgProfileField = 'description' | 'city' | 'address' | 'contact' | 'logo' | 'categories'
export type SpecialistProfileField = 'profile' | 'fullName' | 'specialization' | 'bio' | 'avatar'

export interface SetupMember {
  id: string
  status?: string | null
}

export interface SetupService {
  specialistId: string
  isActive?: boolean
}

export interface SetupSpecialistProfile {
  fullName?: string | null
  name?: string | null
  specialization?: string | null
  bio?: string | null
  avatarUrl?: string | null
}

export interface SetupOrg {
  description?: string | null
  city?: string | null
  address?: string | null
  contactPhone?: string | null
  whatsappNumber?: string | null
  logoUrl?: string | null
  categories?: unknown
  isPublicMarketplaceEnabled?: boolean
}

export interface BookingSetupInput {
  org: SetupOrg
  members: SetupMember[]
  services: SetupService[]
  /** ids of members that have a schedule template saved */
  scheduleOwnerIds: string[]
  /** profile documents (`specialists/{uid}`), by member id; missing key = no document */
  profiles: Record<string, SetupSpecialistProfile | null>
  /** at least one active, serviced specialist has an open slot in the next 30 days */
  hasOpenSlot: boolean
}

export interface SpecialistProfileGap {
  id: string
  /** 'profile' alone means the person never filled it in at all */
  missing: SpecialistProfileField[]
}

export interface BookingSetup {
  isBookable: boolean
  blockers: SetupBlockerId[]
  team: { activeSpecialists: number; removedWithSetup: number }
  services: { active: number; usable: number; ownedByRemoved: number }
  schedule: { usable: number; ownedByRemoved: number; hasOpenSlot: boolean }
  marketplace: { isPublic: boolean; missing: OrgProfileField[] }
  specialistProfiles: { complete: number; gaps: SpecialistProfileGap[] }
  /** 0..100: share of the profile checks that pass, org and team together */
  completionPercent: number
}

const filled = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0

const isActiveMember = (m: SetupMember): boolean => !m.status || m.status === 'active'

export function orgProfileGaps(org: SetupOrg): OrgProfileField[] {
  const missing: OrgProfileField[] = []
  if (!filled(org.description)) missing.push('description')
  if (!filled(org.city)) missing.push('city')
  if (!filled(org.address)) missing.push('address')
  if (!filled(org.contactPhone) && !filled(org.whatsappNumber)) missing.push('contact')
  if (!filled(org.logoUrl)) missing.push('logo')
  if (!Array.isArray(org.categories) || org.categories.length === 0) missing.push('categories')
  return missing
}

export function specialistProfileGap(
  id: string,
  profile: SetupSpecialistProfile | null | undefined
): SpecialistProfileGap | null {
  // Without a profile document the person is left out of the public specialist list entirely.
  if (!profile) return { id, missing: ['profile'] }
  const missing: SpecialistProfileField[] = []
  if (!filled(profile.fullName) && !filled(profile.name)) missing.push('fullName')
  if (!filled(profile.specialization)) missing.push('specialization')
  if (!filled(profile.bio)) missing.push('bio')
  if (!filled(profile.avatarUrl)) missing.push('avatar')
  return missing.length > 0 ? { id, missing } : null
}

export function evaluateBookingSetup(input: BookingSetupInput): BookingSetup {
  const { org, members, services, scheduleOwnerIds, profiles, hasOpenSlot } = input

  const active = new Set(members.filter(isActiveMember).map((m) => m.id))
  const activeServices = services.filter((s) => s.isActive === true)
  const usableServices = activeServices.filter((s) => active.has(s.specialistId))
  const servicesOfRemoved = activeServices.length - usableServices.length

  const usableSchedules = scheduleOwnerIds.filter((id) => active.has(id))
  const schedulesOfRemoved = scheduleOwnerIds.length - usableSchedules.length

  const removedWithSetup = new Set<string>()
  for (const s of activeServices)
    if (!active.has(s.specialistId)) removedWithSetup.add(s.specialistId)
  for (const id of scheduleOwnerIds) if (!active.has(id)) removedWithSetup.add(id)

  const blockers: SetupBlockerId[] = []
  if (active.size === 0) blockers.push('noActiveSpecialist')
  if (usableServices.length === 0) {
    blockers.push(servicesOfRemoved > 0 ? 'serviceOwnersRemoved' : 'noService')
  }
  if (usableSchedules.length === 0) {
    blockers.push(schedulesOfRemoved > 0 ? 'scheduleOwnersRemoved' : 'noSchedule')
  }
  // Only worth a separate message when both of the above are fine.
  if (blockers.length === 0 && !hasOpenSlot) blockers.push('noOpenSlot')

  const gaps: SpecialistProfileGap[] = []
  for (const id of active) {
    const gap = specialistProfileGap(id, profiles[id])
    if (gap) gaps.push(gap)
  }

  const orgMissing = orgProfileGaps(org)
  const checks = 6 + active.size * 4
  const passed =
    6 -
    orgMissing.length +
    (active.size * 4 -
      gaps.reduce((n, g) => n + (g.missing[0] === 'profile' ? 4 : g.missing.length), 0))

  return {
    isBookable: blockers.length === 0,
    blockers,
    team: { activeSpecialists: active.size, removedWithSetup: removedWithSetup.size },
    services: {
      active: activeServices.length,
      usable: usableServices.length,
      ownedByRemoved: servicesOfRemoved,
    },
    schedule: {
      usable: usableSchedules.length,
      ownedByRemoved: schedulesOfRemoved,
      hasOpenSlot,
    },
    marketplace: { isPublic: org.isPublicMarketplaceEnabled === true, missing: orgMissing },
    specialistProfiles: { complete: active.size - gaps.length, gaps },
    completionPercent: Math.round((Math.max(0, passed) / checks) * 100),
  }
}
