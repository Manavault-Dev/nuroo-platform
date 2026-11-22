import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiClient } from '@/lib/b2b/api'

/**
 * Regression tests for "I logged out, signed in with another account, and it
 * logged me back into the old profile".
 *
 * Two layers have to hold:
 *  1. The browser HTTP cache must never answer an authenticated API call
 *     (it is keyed by URL, so user B would be served user A's cached /me).
 *  2. The client's own in-memory cache must not outlive a token change.
 */

const profileFor = (email: string) => ({
  ok: true,
  uid: email,
  email,
  name: email,
  organizations: [{ orgId: `org-of-${email}`, name: `Org of ${email}`, role: 'admin' }],
})

function mockFetchByToken() {
  return vi.fn(async (_url: string, init?: RequestInit) => {
    const auth = new Headers(init?.headers).get('Authorization') ?? ''
    const email = auth.replace('Bearer token-', '')
    return new Response(JSON.stringify(profileFor(email)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  })
}

describe('ApiClient account switching', () => {
  let fetchMock: ReturnType<typeof mockFetchByToken>

  beforeEach(() => {
    fetchMock = mockFetchByToken()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opts every API call out of the browser HTTP cache', async () => {
    const client = new ApiClient('http://api.test/v1')
    client.setToken('token-a@test.dev')

    await client.getMe()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(init.cache).toBe('no-store')
  })

  it('does not let a caller weaken the no-store default by accident', async () => {
    const client = new ApiClient('http://api.test/v1')
    client.setToken('token-a@test.dev')

    await client.request('/anything', { method: 'GET' })

    expect((fetchMock.mock.calls[0][1] as RequestInit).cache).toBe('no-store')
  })

  it("returns the new user's profile after the token changes, never the previous user's", async () => {
    const client = new ApiClient('http://api.test/v1')

    client.setToken('token-a@test.dev')
    const first = await client.getMe()
    expect(first.email).toBe('a@test.dev')

    // Logout, then another account signs in.
    client.setToken(null)
    client.setToken('token-b@test.dev')
    const second = await client.getMe()

    expect(second.email).toBe('b@test.dev')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('reuses its in-memory cache for the SAME user (the speed-up still works)', async () => {
    const client = new ApiClient('http://api.test/v1')
    client.setToken('token-a@test.dev')

    await client.getMe()
    await client.getMe()

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
