import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Early Access Mode decides whether an organization WITHOUT an active paid
 * subscription still gets full access. These tests pin down the rules the
 * founders care about: it can be platform-wide or per organization, it can
 * have an end date, an admin suspension always wins, and a broken setting
 * must never grant free access by accident.
 */

let docs: Record<string, Record<string, unknown> | undefined> = {}
let failPlatformRead = false
const platformReads = vi.fn()

vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({
    doc: (path: string) => ({
      get: async () => {
        if (path === 'system/appConfig') {
          platformReads()
          if (failPlatformRead) throw new Error('firestore unavailable')
        }
        const data = docs[path]
        return { exists: data !== undefined, data: () => data }
      },
    }),
  }),
}))

import {
  evaluateEarlyAccess,
  evaluatePlatformAccess,
  getEarlyAccess,
  getPlatformEarlyAccess,
  invalidateEarlyAccessCache,
  platformFreeByDefault,
} from '../earlyAccess.service.js'

const ts = (date: Date) => ({ toDate: () => date })
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000)

beforeEach(() => {
  docs = {}
  failPlatformRead = false
  platformReads.mockClear()
  invalidateEarlyAccessCache()
  // These suites describe the platform when it CHARGES (the free default is off).
  // The free-by-default behaviour has its own suite at the bottom of the file.
  vi.stubEnv('PLATFORM_FREE_ACCESS', 'false')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('evaluateEarlyAccess', () => {
  it('is off when nothing is configured or it is not enabled', () => {
    expect(evaluateEarlyAccess(undefined).active).toBe(false)
    expect(evaluateEarlyAccess(null).active).toBe(false)
    expect(evaluateEarlyAccess({ enabled: false }).active).toBe(false)
    expect(evaluateEarlyAccess({ enabled: 'true' }).active).toBe(false)
    expect(evaluateEarlyAccess({ endsAt: inDays(5) }).active).toBe(false)
  })

  it('has no end date when endsAt is empty', () => {
    expect(evaluateEarlyAccess({ enabled: true })).toEqual({ active: true, endsAt: null })
    expect(evaluateEarlyAccess({ enabled: true, endsAt: null })).toEqual({
      active: true,
      endsAt: null,
    })
    expect(evaluateEarlyAccess({ enabled: true, endsAt: '' })).toEqual({
      active: true,
      endsAt: null,
    })
  })

  it('is on until the end date and off from then on', () => {
    const endsAt = inDays(10)
    expect(evaluateEarlyAccess({ enabled: true, endsAt }).active).toBe(true)
    expect(evaluateEarlyAccess({ enabled: true, endsAt }, inDays(10.1)).active).toBe(false)
    expect(evaluateEarlyAccess({ enabled: true, endsAt: inDays(-1) }).active).toBe(false)
  })

  it('understands Firestore timestamps, ISO strings and milliseconds', () => {
    const date = inDays(3)
    expect(evaluateEarlyAccess({ enabled: true, endsAt: ts(date) }).endsAt).toEqual(date)
    expect(evaluateEarlyAccess({ enabled: true, endsAt: date.toISOString() }).active).toBe(true)
    expect(evaluateEarlyAccess({ enabled: true, endsAt: date.getTime() }).active).toBe(true)
  })

  it('treats an unreadable end date as OFF, never as "free forever"', () => {
    expect(evaluateEarlyAccess({ enabled: true, endsAt: 'not-a-date' }).active).toBe(false)
  })
})

describe('getEarlyAccess', () => {
  it('is off by default', async () => {
    docs['organizations/org1'] = { name: 'Org', billing: { status: 'expired' } }

    expect(await getEarlyAccess('org1')).toEqual({ active: false, scope: null, endsAt: null })
  })

  it('is off for an organization that does not exist', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }

    expect((await getEarlyAccess('missing')).active).toBe(false)
  })

  it('platform-wide switch gives every organization access', async () => {
    docs['organizations/org1'] = { billing: { status: 'expired' } }
    docs['organizations/org2'] = { name: 'No billing at all' }
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }

    expect(await getEarlyAccess('org1')).toMatchObject({
      active: true,
      scope: 'platform',
      endsAt: null,
    })
    expect(await getEarlyAccess('org2')).toMatchObject({ active: true, scope: 'platform' })
  })

  it('a grant to one organization does not give access to another', async () => {
    docs['organizations/pilot'] = { earlyAccess: { enabled: true, endsAt: ts(inDays(30)) } }
    docs['organizations/other'] = { billing: { status: 'expired' } }

    expect((await getEarlyAccess('pilot')).scope).toBe('org')
    expect((await getEarlyAccess('other')).active).toBe(false)
  })

  it('reports the end date of the pilot', async () => {
    const endsAt = inDays(21)
    docs['organizations/pilot'] = { earlyAccess: { enabled: true, endsAt: ts(endsAt) } }

    const result = await getEarlyAccess('pilot')

    expect(result.endsAt).toEqual(endsAt)
  })

  it('stops when the pilot period is over (the organization keeps its data, only the access ends)', async () => {
    docs['organizations/pilot'] = {
      name: 'Kept',
      earlyAccess: { enabled: true, endsAt: ts(inDays(-1)) },
    }

    expect((await getEarlyAccess('pilot')).active).toBe(false)
  })

  it('uses whichever switch lasts longest, and no end date beats any date', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: true, endsAt: inDays(10).toISOString() } }
    docs['organizations/a'] = { earlyAccess: { enabled: true, endsAt: ts(inDays(60)) } }
    docs['organizations/b'] = { earlyAccess: { enabled: true, endsAt: ts(inDays(2)) } }
    docs['organizations/c'] = { earlyAccess: { enabled: true } }

    expect((await getEarlyAccess('a')).scope).toBe('org') // 60 days > platform 10
    expect((await getEarlyAccess('b')).scope).toBe('platform') // platform 10 > org 2
    expect((await getEarlyAccess('c')).endsAt).toBeNull() // no end date wins
  })

  it('never overrides a deliberate suspension', async () => {
    docs['organizations/bad'] = { billing: { status: 'suspended' }, earlyAccess: { enabled: true } }
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }

    expect((await getEarlyAccess('bad')).active).toBe(false)
  })

  it('does not grant access when the platform setting cannot be read', async () => {
    docs['organizations/org1'] = { billing: { status: 'expired' } }
    failPlatformRead = true

    expect((await getEarlyAccess('org1')).active).toBe(false)
  })

  it('still honors an organization grant when the platform setting cannot be read', async () => {
    docs['organizations/pilot'] = { earlyAccess: { enabled: true } }
    failPlatformRead = true

    expect((await getEarlyAccess('pilot')).scope).toBe('org')
  })

  it('does not read the platform setting again on every request (short cache)', async () => {
    docs['organizations/org1'] = {}
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }

    await getEarlyAccess('org1')
    await getEarlyAccess('org1')
    await getEarlyAccess('org1')

    expect(platformReads).toHaveBeenCalledTimes(1)
  })

  it('picks up a change right away once the cache is invalidated', async () => {
    docs['organizations/org1'] = {}
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }
    expect((await getEarlyAccess('org1')).active).toBe(true)

    docs['system/appConfig'] = { earlyAccess: { enabled: false } }
    invalidateEarlyAccessCache()

    expect((await getEarlyAccess('org1')).active).toBe(false)
  })

  it('uses an already loaded organization document without reading it again', async () => {
    docs['system/appConfig'] = { earlyAccess: { enabled: true } }

    const result = await getEarlyAccess('org1', { billing: { status: 'expired' } })

    expect(result.active).toBe(true)
  })
})

describe('free by default (the platform has no paywall until someone turns it on)', () => {
  beforeEach(() => {
    vi.unstubAllEnvs() // PLATFORM_FREE_ACCESS not set
  })

  it('is free when nothing is configured at all', async () => {
    docs['organizations/org1'] = { name: 'Org', billing: { status: 'expired' } }

    expect(await getEarlyAccess('org1')).toEqual({ active: true, scope: 'platform', endsAt: null })
  })

  it('is free for an organization with no billing data whatsoever', async () => {
    docs['organizations/fresh'] = { name: 'Fresh' }

    expect((await getEarlyAccess('fresh')).active).toBe(true)
  })

  it('stays free when the platform setting cannot be read (no paywall from a hiccup)', async () => {
    docs['organizations/org1'] = { billing: { status: 'expired' } }
    failPlatformRead = true

    expect((await getEarlyAccess('org1')).active).toBe(true)
  })

  it('an explicit "enabled: false" turns the free period off', async () => {
    docs['organizations/org1'] = { billing: { status: 'expired' } }
    docs['system/appConfig'] = { earlyAccess: { enabled: false } }

    expect((await getEarlyAccess('org1')).active).toBe(false)
  })

  it('an explicit end date in the past ends it too', async () => {
    docs['organizations/org1'] = {}
    docs['system/appConfig'] = { earlyAccess: { enabled: true, endsAt: ts(inDays(-1)) } }

    expect((await getEarlyAccess('org1')).active).toBe(false)
  })

  it('keeps an explicit end date in the future', async () => {
    const endsAt = inDays(30)
    docs['organizations/org1'] = {}
    docs['system/appConfig'] = { earlyAccess: { enabled: true, endsAt: ts(endsAt) } }

    expect(await getEarlyAccess('org1')).toMatchObject({ active: true, endsAt })
  })

  it('a malformed setting (typo, wrong type, unreadable date) falls back to free instead of locking', async () => {
    docs['organizations/org1'] = {}
    for (const bad of [
      { enabled: 'false' },
      { enabled: 0 },
      { endsAt: ts(inDays(-5)) },
      { enabled: true, endsAt: 'not-a-date' },
    ]) {
      invalidateEarlyAccessCache()
      docs['system/appConfig'] = { earlyAccess: bad }
      expect((await getEarlyAccess('org1')).active).toBe(true)
    }
  })

  it('PLATFORM_FREE_ACCESS=false switches the default off for a deployment', async () => {
    vi.stubEnv('PLATFORM_FREE_ACCESS', 'false')
    docs['organizations/org1'] = { billing: { status: 'expired' } }

    expect(platformFreeByDefault()).toBe(false)
    expect((await getEarlyAccess('org1')).active).toBe(false)
  })

  it('any other value of PLATFORM_FREE_ACCESS keeps it free', () => {
    for (const v of ['true', '1', '', 'yes']) {
      vi.stubEnv('PLATFORM_FREE_ACCESS', v)
      expect(platformFreeByDefault()).toBe(true)
    }
  })

  it('an explicit setting beats the default in both directions', () => {
    expect(evaluatePlatformAccess({ enabled: true }, new Date(), false).active).toBe(true)
    expect(evaluatePlatformAccess({ enabled: false }, new Date(), true).active).toBe(false)
  })

  it('a deliberate suspension still wins over free access', async () => {
    docs['organizations/bad'] = { billing: { status: 'suspended' } }

    expect((await getEarlyAccess('bad')).active).toBe(false)
  })

  it('the reminder job sees the platform as free with no end date', async () => {
    expect(await getPlatformEarlyAccess()).toEqual({ active: true, endsAt: null })
  })
})
