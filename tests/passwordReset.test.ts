import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_BASE_URL } from '@/lib/b2b/api/core'
import { requestPasswordReset } from '@/lib/b2b/passwordReset'

const fetchMock = vi.fn()
vi.stubGlobal('fetch', fetchMock)

afterEach(() => fetchMock.mockReset())

const reply = (status: number) => ({ ok: status >= 200 && status < 300, status })

describe('requestPasswordReset', () => {
  it('asks the versioned API (the unversioned path is a 404) with the trimmed email and language', async () => {
    fetchMock.mockResolvedValue(reply(200))

    await expect(requestPasswordReset('  anna@example.com ', 'ky')).resolves.toBe('sent')

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`${API_BASE_URL}/auth/forgot-password`)
    expect(url).toMatch(/\/v1\/auth\/forgot-password$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ email: 'anna@example.com', lang: 'ky' })
  })

  it('never claims the email was sent when the server did not accept the request', async () => {
    fetchMock.mockResolvedValue(reply(404))
    await expect(requestPasswordReset('anna@example.com', 'ru')).resolves.toBe('failed')

    fetchMock.mockResolvedValue(reply(500))
    await expect(requestPasswordReset('anna@example.com', 'ru')).resolves.toBe('failed')

    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(requestPasswordReset('anna@example.com', 'ru')).resolves.toBe('failed')
  })

  it('tells too many attempts apart, so the person knows to wait', async () => {
    fetchMock.mockResolvedValue(reply(429))
    await expect(requestPasswordReset('anna@example.com', 'ru')).resolves.toBe('too_many')
  })

  it('falls back to Russian for a language the server does not know', async () => {
    fetchMock.mockResolvedValue(reply(200))
    await requestPasswordReset('anna@example.com', 'de')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).lang).toBe('ru')
  })
})
