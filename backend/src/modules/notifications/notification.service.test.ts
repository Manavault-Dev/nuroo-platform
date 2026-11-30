import { format } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({
    doc: () => ({
      get: async () => ({
        exists: true,
        data: () => ({ pushToken: 'ExponentPushToken[test]' }),
      }),
    }),
    collection: () => ({
      where: () => ({ count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) }),
    }),
  }),
}))

import { dispatch, pollExpoReceipts } from './notification.service.js'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('notification log formatting', () => {
  it('keeps user ID format tokens literal and preserves the push error', async () => {
    const userId = 'user-%s-%d-%j'
    const message = 'Provider rejected the push'
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [{ status: 'error', message }] }),
      })
    )

    await dispatch({
      userId,
      role: 'parent',
      type: 'org_post_published',
      category: 'organizationUpdates',
      title: 'News',
      body: 'Body',
      channel: 'push',
    })

    expect(log).toHaveBeenCalledTimes(1)
    expect(format(...log.mock.calls[0])).toBe(
      `[Notifications] Expo ticket error for user ${userId}: ${message}`
    )
  })

  it('keeps receipt ID format tokens literal and preserves error details', async () => {
    const ticketId = 'ticket-%s-%d-%j'
    const message = 'Provider rejected the receipt'
    const error = 'MessageTooBig'
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: { [ticketId]: { status: 'error', message, details: { error } } },
        }),
      })
    )

    await pollExpoReceipts([ticketId], {}, {})

    expect(log).toHaveBeenCalledTimes(1)
    expect(format(...log.mock.calls[0])).toBe(
      `[Notifications] Receipt error for ticket ${ticketId}: ${message} ${error}`
    )
  })
})
