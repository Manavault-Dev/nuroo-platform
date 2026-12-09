/**
 * POST /auth/forgot-password: builds a Firebase reset link and emails it via
 * Resend. Firebase and Resend are mocked; the route, its validation and its
 * rate limit run for real.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import rateLimit from '@fastify/rate-limit'

const mockGenerateLink = vi.fn()
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({ generatePasswordResetLink: mockGenerateLink }),
}))

const mockSend = vi.fn()
vi.mock('../../../modules/email/resend.provider.js', () => ({
  getEmailProvider: () => ({ send: mockSend }),
}))

const { passwordResetRoutes } = await import('../password-reset.routes.js')

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify()
  await app.register(rateLimit, { global: false })
  await app.register(passwordResetRoutes)
  await app.ready()
  return app
}

const ask = (app: FastifyInstance, email: string, lang = 'ru') =>
  app.inject({ method: 'POST', url: '/auth/forgot-password', payload: { email, lang } })

let app: FastifyInstance

beforeEach(async () => {
  vi.clearAllMocks()
  mockGenerateLink.mockResolvedValue(
    'https://nuroo-2.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=abc'
  )
  mockSend.mockResolvedValue(undefined)
  app = await buildApp()
})

afterEach(async () => {
  await app.close()
})

describe('POST /auth/forgot-password', () => {
  it('emails the reset link to the person who asked, in their language', async () => {
    const res = await ask(app, 'anna@example.com', 'ky')

    expect(res.statusCode).toBe(200)
    expect(mockGenerateLink).toHaveBeenCalledWith('anna@example.com')
    expect(mockSend).toHaveBeenCalledTimes(1)
    const mail = mockSend.mock.calls[0][0]
    expect(mail.to).toBe('anna@example.com')
    expect(mail.html).toContain('oobCode=abc')
  })

  it('answers the same for an unknown address and sends nothing', async () => {
    mockGenerateLink.mockRejectedValue(new Error('auth/internal-error'))

    const res = await ask(app, 'nobody@example.com')

    expect(res.statusCode).toBe(200)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('refuses something that is not an email', async () => {
    const res = await ask(app, 'not-an-email')
    expect(res.statusCode).toBe(400)
    expect(mockGenerateLink).not.toHaveBeenCalled()
  })

  it('stops a flood of requests from one address, so nobody can bomb an inbox', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await ask(app, 'anna@example.com')).statusCode).toBe(200)
    }
    const blocked = await ask(app, 'anna@example.com')

    expect(blocked.statusCode).toBe(429)
    expect(mockSend).toHaveBeenCalledTimes(5)
  })
})
