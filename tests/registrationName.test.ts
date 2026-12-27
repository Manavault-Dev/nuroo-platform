import { beforeEach, describe, expect, it, vi } from 'vitest'

import { saveRegistrationName } from '@/lib/b2b/registrationName'

const api = vi.hoisted(() => ({ getMe: vi.fn(), createProfile: vi.fn() }))
const session = vi.hoisted(() => ({
  user: null as null | { displayName: string | null; email: string },
}))

vi.mock('@/lib/b2b/api', () => ({ apiClient: api }))
vi.mock('@/lib/b2b/authClient', () => ({ getCurrentUser: () => session.user }))

beforeEach(() => {
  vi.clearAllMocks()
  session.user = { displayName: 'Айзада Маратова', email: 'aizada@mail.com' }
})

describe('name typed at registration', () => {
  it.each(['', 'aizada'])('replaces the placeholder %j', async (name) => {
    api.getMe.mockResolvedValue({ name })
    await saveRegistrationName()
    expect(api.createProfile).toHaveBeenCalledWith('Айзада Маратова')
  })

  it('never replaces a name the specialist already has', async () => {
    api.getMe.mockResolvedValue({ name: 'Айзада М.' })
    await saveRegistrationName()
    expect(api.createProfile).not.toHaveBeenCalled()
  })

  it('does nothing without a name on the account', async () => {
    session.user = { displayName: null, email: 'aizada@mail.com' }
    await saveRegistrationName()
    expect(api.getMe).not.toHaveBeenCalled()
  })

  it('does not stop sign-up when the server fails', async () => {
    api.getMe.mockRejectedValue(new Error('down'))
    await expect(saveRegistrationName()).resolves.toBeUndefined()
  })
})
