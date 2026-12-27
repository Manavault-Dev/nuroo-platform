/** What the cabinet-creation screens decide, kept apart from the screens so it is tested. */
import type { SignupKind } from './signupKind'

/** The chips on "About you": the stored specialty and the catalog category it belongs to. */
export const SPECIALTIES = [
  { key: 'speech', stored: 'Логопед', category: 'Speech Therapy' },
  { key: 'psychologist', stored: 'Психолог', category: 'Psychology' },
  { key: 'defectologist', stored: 'Дефектолог', category: null },
  { key: 'aba', stored: 'ABA-терапист', category: 'ABA' },
  { key: 'neuro', stored: 'Нейропсихолог', category: 'Psychology' },
] as const

export type SpecialtyKey = (typeof SPECIALTIES)[number]['key'] | 'other'

export function specialtyText(selected: SpecialtyKey[], custom: string): string {
  const names: string[] = SPECIALTIES.filter((s) => selected.includes(s.key)).map((s) => s.stored)
  if (selected.includes('other') && custom.trim()) names.push(custom.trim())
  return names.join(', ')
}

export function specialtyCategories(selected: SpecialtyKey[]): string[] {
  const categories = SPECIALTIES.filter((s) => selected.includes(s.key)).map((s) => s.category)
  return [...new Set(categories.filter((c): c is NonNullable<typeof c> => c !== null))]
}

const CURRENCIES: Record<string, string> = {
  KG: 'KGS',
  KZ: 'KZT',
  RU: 'RUB',
  UZ: 'UZS',
  PL: 'PLN',
  DE: 'EUR',
  US: 'USD',
  GB: 'GBP',
  TR: 'TRY',
  AE: 'AED',
}

export const currencyFor = (country: string): string => CURRENCIES[country] ?? 'KGS'

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Day = (typeof DAYS)[number]

export interface Hours {
  days: Day[]
  start: string
  end: string
  hasBreak: boolean
  breakStart: string
  breakEnd: string
}

export const DEFAULT_HOURS: Hours = {
  days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  start: '09:00',
  end: '18:00',
  hasBreak: true,
  breakStart: '13:00',
  breakEnd: '14:00',
}

export type HoursError = 'days' | 'end' | 'break'

/** `HH:MM` strings compare correctly as text. */
export function hoursError(h: Hours): HoursError | null {
  if (h.days.length === 0) return 'days'
  if (!h.start || !h.end || h.end <= h.start) return 'end'
  if (h.hasBreak && !(h.start < h.breakStart && h.breakStart < h.breakEnd && h.breakEnd < h.end)) {
    return 'break'
  }
  return null
}

/** A break is the gap between two working ranges. */
export function weekSchedule(h: Hours): Record<string, { start: string; end: string }[]> {
  const ranges = h.hasBreak
    ? [
        { start: h.start, end: h.breakStart },
        { start: h.breakEnd, end: h.end },
      ]
    : [{ start: h.start, end: h.end }]
  return Object.fromEntries(DAYS.filter((d) => h.days.includes(d)).map((d) => [d, ranges]))
}

export const DEFAULT_DURATION = 45

export interface About {
  kind: SignupKind
  /** The specialist's own name, or the centre's: it becomes the organization's name. */
  name: string
  country: string
  centreType: 'development_center' | 'kindergarten' | 'school' | 'other'
  photo: File | null
  specialties: SpecialtyKey[]
  customSpecialty: string
  categories: string[]
  price: string
  duration: string
  publish: boolean
}

export type AboutError = 'name' | 'specialty' | 'price' | 'duration'

export function aboutErrors(about: About): AboutError[] {
  const errors: AboutError[] = []
  if (!about.name.trim()) errors.push('name')
  if (about.kind !== 'specialist') return errors

  if (!specialtyText(about.specialties, about.customSpecialty)) errors.push('specialty')
  const price = Number(about.price)
  if (about.price.trim() === '' || !Number.isFinite(price) || price < 0) errors.push('price')
  const duration = Number(about.duration || DEFAULT_DURATION)
  if (!Number.isInteger(duration) || duration < 5 || duration > 480) errors.push('duration')
  return errors
}

interface ProfileApi {
  updateOrganization(
    orgId: string,
    updates: {
      name?: string
      categories?: string[]
      logoUrl?: string
      isPublicMarketplaceEnabled?: boolean
    }
  ): Promise<unknown>
  uploadOrganizationImage(orgId: string, file: File, kind: 'logo'): Promise<{ url: string }>
  createProfile(name: string): Promise<unknown>
  uploadMyAvatar(file: File): Promise<unknown>
  getOrgServices(orgId: string): Promise<{ services: { id: string; specialistId: string }[] }>
  createOrgService(
    orgId: string,
    service: {
      name: string
      durationMinutes: number
      price: number
      currency: string
      specialistId: string
    }
  ): Promise<unknown>
  updateOrgService(
    orgId: string,
    serviceId: string,
    service: { name: string; durationMinutes: number; price: number; currency: string }
  ): Promise<unknown>
}

/**
 * Fills the organization in from the first step. Safe to repeat: after a failure or a trip
 * back from the next step it updates what is there instead of adding a second service.
 */
export async function saveAbout(input: {
  api: ProfileApi
  saveSpecialty: (specialty: string) => Promise<unknown>
  orgId: string
  uid: string
  about: About
  serviceName: string
}): Promise<void> {
  const { api, saveSpecialty, orgId, uid, about, serviceName } = input
  const specialist = about.kind === 'specialist'
  const categories = specialist ? specialtyCategories(about.specialties) : about.categories

  // Uploading only stores the picture; the organization keeps it once its address is saved.
  const logo = about.photo ? await api.uploadOrganizationImage(orgId, about.photo, 'logo') : null

  await api.updateOrganization(orgId, {
    name: about.name.trim(),
    categories,
    isPublicMarketplaceEnabled: about.publish,
    ...(logo ? { logoUrl: logo.url } : {}),
  })
  if (!specialist) return

  await api.createProfile(about.name.trim())
  if (about.photo) await api.uploadMyAvatar(about.photo)
  await saveSpecialty(specialtyText(about.specialties, about.customSpecialty))

  const service = {
    name: serviceName,
    durationMinutes: Number(about.duration || DEFAULT_DURATION),
    price: Number(about.price),
    currency: currencyFor(about.country),
  }
  const { services } = await api.getOrgServices(orgId)
  const mine = services.find((s) => s.specialistId === uid)
  if (mine) await api.updateOrgService(orgId, mine.id, service)
  else await api.createOrgService(orgId, { ...service, specialistId: uid })
}

const CALENDAR_RETURN = 'nuroo:calendar-return'

/** Google sends people back to the integrations page; this brings them on to onboarding. */
export function rememberCalendarReturn(path: string): void {
  try {
    sessionStorage.setItem(CALENDAR_RETURN, path)
  } catch {
    // Without storage they stay on the integrations page, which also shows the result.
  }
}

export function takeCalendarReturn(): string | null {
  try {
    const path = sessionStorage.getItem(CALENDAR_RETURN)
    sessionStorage.removeItem(CALENDAR_RETURN)
    return path?.startsWith('/b2b/onboarding?') ? path : null
  } catch {
    return null
  }
}
