import { describe, it, expect } from 'vitest'
import { localDate, localToUtc, orgTimeZone } from './orgTimeZone.js'

describe('orgTimeZone', () => {
  it.each([
    ['KG', 'Asia/Bishkek'],
    ['UZ', 'Asia/Tashkent'],
    ['KZ', 'Asia/Almaty'],
    ['TR', 'Europe/Istanbul'],
    ['Узбекистан', 'Asia/Tashkent'],
    [' uzbekistan ', 'Asia/Tashkent'],
  ])('takes the zone from the country %s', (country, zone) => {
    expect(orgTimeZone({ country })).toBe(zone)
  })

  it('trusts the country over the device where the country has one zone', () => {
    expect(orgTimeZone({ country: 'UZ', timeZone: 'Europe/Berlin' })).toBe('Asia/Tashkent')
  })

  it('asks the sign-up device where the country has several, or none', () => {
    expect(orgTimeZone({ country: 'RU', timeZone: 'Asia/Yekaterinburg' })).toBe(
      'Asia/Yekaterinburg'
    )
    expect(orgTimeZone({ country: 'ONLINE', timeZone: 'Asia/Tashkent' })).toBe('Asia/Tashkent')
    expect(orgTimeZone({ country: 'RU' })).toBe('Europe/Moscow')
  })

  it('falls back to Bishkek, and ignores a zone that does not exist', () => {
    expect(orgTimeZone(undefined)).toBe('Asia/Bishkek')
    expect(orgTimeZone({ country: null, timeZone: 'Mars/Olympus' })).toBe('Asia/Bishkek')
  })
})

describe('local times', () => {
  it('turns the centre’s wall clock into a moment', () => {
    expect(localToUtc('2099-12-05', '10:30', 'Asia/Bishkek')).toBe(
      Date.parse('2099-12-05T04:30:00Z')
    )
    expect(localToUtc('2099-12-05', '10:30', 'Asia/Tashkent')).toBe(
      Date.parse('2099-12-05T05:30:00Z')
    )
  })

  it('follows daylight saving time', () => {
    expect(localToUtc('2027-01-15', '10:00', 'Europe/Berlin')).toBe(
      Date.parse('2027-01-15T09:00:00Z')
    )
    expect(localToUtc('2027-07-15', '10:00', 'Europe/Berlin')).toBe(
      Date.parse('2027-07-15T08:00:00Z')
    )
  })

  it('knows that the date differs from place to place', () => {
    const late = Date.parse('2099-12-05T18:30:00Z')
    expect(localDate(late, 'Asia/Bishkek')).toBe('2099-12-06')
    expect(localDate(late, 'Asia/Tashkent')).toBe('2099-12-05')
  })
})
