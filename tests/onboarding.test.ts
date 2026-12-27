import { describe, expect, it, vi } from 'vitest'
import { detectCountry } from '@/lib/b2b/countries'
import {
  aboutErrors,
  currencyFor,
  DEFAULT_HOURS,
  hoursError,
  rememberCalendarReturn,
  saveAbout,
  specialtyCategories,
  specialtyText,
  takeCalendarReturn,
  weekSchedule,
  type About,
} from '@/lib/b2b/onboarding'
import { ORG_CATEGORIES } from '@/lib/b2b/countries'

const about = (patch: Partial<About> = {}): About => ({
  kind: 'specialist',
  name: ' Aizada Asanova ',
  country: 'KG',
  centreType: 'development_center',
  photo: null,
  specialties: ['speech'],
  customSpecialty: '',
  categories: [],
  price: '1500',
  duration: '',
  publish: true,
  ...patch,
})

function fakeApi(services: { id: string; specialistId: string }[] = []) {
  return {
    updateOrganization: vi.fn().mockResolvedValue({}),
    uploadOrganizationImage: vi.fn().mockResolvedValue({ url: 'https://img.test/logo.png' }),
    uploadMyAvatar: vi.fn().mockResolvedValue({}),
    createProfile: vi.fn().mockResolvedValue({}),
    getOrgServices: vi.fn().mockResolvedValue({ services }),
    createOrgService: vi.fn().mockResolvedValue({}),
    updateOrgService: vi.fn().mockResolvedValue({}),
  }
}

const save = (api: ReturnType<typeof fakeApi>, data: About, saveSpecialty = vi.fn()) =>
  saveAbout({
    api,
    saveSpecialty,
    orgId: 'org1',
    uid: 'u1',
    about: data,
    serviceName: 'Session',
  })

describe('specialties', () => {
  it('only maps to categories the catalogue knows, each once', () => {
    const categories = specialtyCategories(['speech', 'psychologist', 'neuro', 'defectologist'])
    expect(categories).toEqual(['Speech Therapy', 'Psychology'])
    const known = ORG_CATEGORIES.map((c) => c.key)
    expect(specialtyCategories(['aba', 'speech', 'other']).every((c) => known.includes(c))).toBe(
      true
    )
  })

  it('writes the chosen specialties, with a typed one for "other"', () => {
    expect(specialtyText(['speech', 'other'], ' Art therapist ')).toBe('Логопед, Art therapist')
    expect(specialtyText(['other'], '  ')).toBe('')
  })
})

describe('first step checks', () => {
  it('asks a specialist for name, specialty and price', () => {
    expect(aboutErrors(about({ name: ' ', specialties: [], price: '' }))).toEqual([
      'name',
      'specialty',
      'price',
    ])
  })

  it('accepts a free session and the default length, rejects an impossible one', () => {
    expect(aboutErrors(about({ price: '0' }))).toEqual([])
    expect(aboutErrors(about({ duration: '600' }))).toEqual(['duration'])
  })

  it('asks a centre only for its name', () => {
    const centre = about({ kind: 'development_center', specialties: [], price: '' })
    expect(aboutErrors(centre)).toEqual([])
  })

  it('prices in the money of the country', () => {
    expect(currencyFor('KG')).toBe('KGS')
    expect(currencyFor('KZ')).toBe('KZT')
    expect(currencyFor('ONLINE')).toBe('KGS')
  })
})

describe('working hours', () => {
  it('turns a break into two working ranges, in week order', () => {
    const schedule = weekSchedule({ ...DEFAULT_HOURS, days: ['tue', 'mon'] })
    expect(Object.keys(schedule)).toEqual(['mon', 'tue'])
    expect(schedule.mon).toEqual([
      { start: '09:00', end: '13:00' },
      { start: '14:00', end: '18:00' },
    ])
    expect(weekSchedule({ ...DEFAULT_HOURS, hasBreak: false }).fri).toEqual([
      { start: '09:00', end: '18:00' },
    ])
  })

  it('refuses no days, a day that ends before it starts and a break outside it', () => {
    expect(hoursError(DEFAULT_HOURS)).toBeNull()
    expect(hoursError({ ...DEFAULT_HOURS, days: [] })).toBe('days')
    expect(hoursError({ ...DEFAULT_HOURS, end: '08:00' })).toBe('end')
    expect(hoursError({ ...DEFAULT_HOURS, end: '13:30' })).toBe('break')
    expect(hoursError({ ...DEFAULT_HOURS, end: '13:30', hasBreak: false })).toBeNull()
  })
})

describe('saving the first step', () => {
  it('keeps the uploaded logo on the organization and publishes it', async () => {
    const api = fakeApi()
    const photo = new File(['x'], 'me.png', { type: 'image/png' })
    await save(api, about({ photo }))

    expect(api.updateOrganization).toHaveBeenCalledWith('org1', {
      name: 'Aizada Asanova',
      categories: ['Speech Therapy'],
      isPublicMarketplaceEnabled: true,
      logoUrl: 'https://img.test/logo.png',
    })
    expect(api.uploadMyAvatar).toHaveBeenCalledWith(photo)
  })

  it('creates the service the first time and updates it afterwards', async () => {
    const first = fakeApi()
    await save(first, about())
    expect(first.createOrgService).toHaveBeenCalledWith('org1', {
      name: 'Session',
      durationMinutes: 45,
      price: 1500,
      currency: 'KGS',
      specialistId: 'u1',
    })

    const again = fakeApi([{ id: 's1', specialistId: 'u1' }])
    await save(again, about({ price: '2000' }))
    expect(again.createOrgService).not.toHaveBeenCalled()
    expect(again.updateOrgService).toHaveBeenCalledWith(
      'org1',
      's1',
      expect.objectContaining({ price: 2000 })
    )
  })

  it('gives a centre no service and no personal profile', async () => {
    const api = fakeApi()
    const saveSpecialty = vi.fn()
    await save(api, about({ kind: 'development_center', categories: ['ABA'] }), saveSpecialty)

    expect(api.updateOrganization).toHaveBeenCalledWith(
      'org1',
      expect.objectContaining({ categories: ['ABA'] })
    )
    expect(api.createProfile).not.toHaveBeenCalled()
    expect(api.getOrgServices).not.toHaveBeenCalled()
    expect(saveSpecialty).not.toHaveBeenCalled()
  })
})

describe('coming back from Google', () => {
  it('returns once, and only to onboarding', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })

    rememberCalendarReturn('/b2b/onboarding?step=calendar&orgId=o1')
    expect(takeCalendarReturn()).toBe('/b2b/onboarding?step=calendar&orgId=o1')
    expect(takeCalendarReturn()).toBeNull()

    rememberCalendarReturn('https://elsewhere.test/')
    expect(takeCalendarReturn()).toBeNull()
    vi.unstubAllGlobals()
  })
})

describe('the country nobody is asked for', () => {
  it.each([
    ['Asia/Bishkek', 'KG'],
    ['Asia/Tashkent', 'UZ'],
    ['Asia/Almaty', 'KZ'],
    ['Asia/Yekaterinburg', 'RU'],
    ['Europe/Moscow', 'RU'],
    ['America/Chicago', 'US'],
    ['America/Indiana/Indianapolis', 'US'],
  ])('is read from the device time zone %s', (timeZone, country) => {
    expect(detectCountry({ timeZone })).toBe(country)
  })

  it('falls back to the phone code', () => {
    expect(detectCountry({ phone: '+998901234567' })).toBe('UZ')
    expect(detectCountry({ phone: '+77011234567' })).toBe('KZ')
    expect(detectCountry({ timeZone: 'Asia/Tokyo', phone: '+79161234567' })).toBe('RU')
  })

  it('believes the device over a foreign SIM card', () => {
    expect(detectCountry({ timeZone: 'Asia/Tashkent', phone: '+996700000000' })).toBe('UZ')
  })

  it('does not guess when nothing says', () => {
    expect(detectCountry({ timeZone: 'Asia/Tokyo', phone: null })).toBe('')
    expect(detectCountry({})).toBe('')
  })
})
