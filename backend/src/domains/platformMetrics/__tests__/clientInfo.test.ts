import { afterEach, describe, expect, it, vi } from 'vitest'

import { forgetRecordedActivity, recordClient } from '../activity.js'
import { clientOf, countryOfIp, platformOfUserAgent, setCountryLookup } from '../clientInfo.js'

afterEach(() => setCountryLookup(undefined))

describe('the kind of device', () => {
  it.each([
    ['nuroo/1.5.1 CFNetwork/1498.700.2 Darwin/23.6.0', 'ios'],
    ['Nuroo/12 CFNetwork/1490.0.4 Darwin/23.4.0', 'ios'],
    ['okhttp/4.12.0', 'android'],
    ['Dalvik/2.1.0 (Linux; U; Android 14; Pixel 8)', 'android'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', 'web'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1', 'web'],
    ['Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36', 'web'],
    ['curl/8.4.0', 'other'],
    ['', 'other'],
    [undefined, 'other'],
  ] as const)('%s is %s', (userAgent, platform) => {
    expect(platformOfUserAgent(userAgent)).toBe(platform)
  })

  it('reads the first header when there are several, and never a huge one', () => {
    expect(platformOfUserAgent(['okhttp/4.12.0', 'x'])).toBe('android')
    expect(platformOfUserAgent('x'.repeat(10_000) + 'okhttp')).toBe('other')
  })
})

describe('the country', () => {
  it('comes from the address through the database, upper case, two letters', () => {
    setCountryLookup((ip) => (ip === '1.2.3.4' ? { country: 'KG' } : null))
    expect(countryOfIp('1.2.3.4')).toBe('KG')
  })

  it('reads an IPv4 address wrapped as IPv6', () => {
    setCountryLookup((ip) => (ip === '1.2.3.4' ? { country: 'UZ' } : null))
    expect(countryOfIp('::ffff:1.2.3.4')).toBe('UZ')
  })

  it('is unknown, not wrong, for a private or missing address or a broken database', () => {
    setCountryLookup(() => null)
    expect(countryOfIp('10.0.0.1')).toBeNull()
    expect(countryOfIp('')).toBeNull()
    expect(countryOfIp(undefined)).toBeNull()
    setCountryLookup(() => {
      throw new Error('corrupt database')
    })
    expect(countryOfIp('1.2.3.4')).toBeNull()
    setCountryLookup(() => ({ country: 'kyrgyzstan' }))
    expect(countryOfIp('1.2.3.4')).toBeNull()
  })

  it('works with the real database that ships with the package', () => {
    expect(countryOfIp('8.8.8.8')).toBe('US')
    expect(countryOfIp('192.168.1.10')).toBeNull()
  })
})

describe('a request', () => {
  it('gives the country and the device, and nothing else', () => {
    setCountryLookup(() => ({ country: 'KZ' }))
    const client = clientOf({ ip: '5.6.7.8', headers: { 'user-agent': 'okhttp/4.12.0' } })
    expect(client).toEqual({ country: 'KZ', platform: 'android' })
  })
})

describe('recordClient', () => {
  const fakeDb = () => {
    const writes: Array<{ path: string; data: Record<string, unknown> }> = []
    const doc = (path: string) => ({
      set: vi.fn(async (data: Record<string, unknown>) => {
        writes.push({ path, data })
      }),
    })
    return { db: { doc } as never, writes }
  }
  const NOW = new Date('2026-12-09T06:00:00Z')

  it('writes the country and device to today and to the account, once for the same ones', () => {
    forgetRecordedActivity()
    const { db, writes } = fakeDb()

    recordClient(db, 'u1', { country: 'KG', platform: 'ios' }, NOW)
    recordClient(db, 'u1', { country: 'KG', platform: 'ios' }, NOW)

    expect(writes.map((w) => w.path)).toEqual(['userActivityDays/2026-12-09_u1', 'userClients/u1'])
    expect(writes[0].data).toMatchObject({
      uid: 'u1',
      day: '2026-12-09',
      country: 'KG',
      platform: 'ios',
    })
    expect(writes[1].data).toMatchObject({ uid: 'u1', country: 'KG', platform: 'ios' })
  })

  it('records a second device the same day, and never the address', () => {
    forgetRecordedActivity()
    const { db, writes } = fakeDb()

    recordClient(db, 'u1', { country: 'KG', platform: 'ios' }, NOW)
    recordClient(db, 'u1', { country: 'KG', platform: 'web' }, NOW)

    expect(writes).toHaveLength(4)
    expect(JSON.stringify(writes)).not.toMatch(/\d+\.\d+\.\d+\.\d+/)
  })

  it('does not erase a known country when this request has none', () => {
    forgetRecordedActivity()
    const { db, writes } = fakeDb()

    recordClient(db, 'u1', { country: null, platform: 'android' }, NOW)

    for (const w of writes) expect(w.data).not.toHaveProperty('country')
    expect(writes[1].data).not.toHaveProperty('countries')
  })

  it('never throws, and tries again after a failed write', async () => {
    forgetRecordedActivity()
    const set = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(undefined)
    const db = { doc: () => ({ set }) } as never

    expect(() => recordClient(db, 'u9', { country: 'KG', platform: 'ios' }, NOW)).not.toThrow()
    await new Promise((r) => setTimeout(r, 0))
    recordClient(db, 'u9', { country: 'KG', platform: 'ios' }, NOW)

    expect(set.mock.calls.length).toBeGreaterThan(2)
  })
})
