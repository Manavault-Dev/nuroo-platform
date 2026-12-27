import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ForgotPasswordPage from '@/app/[locale]/(b2b)/b2b/forgot-password/page'
import LoginPage from '@/app/[locale]/(b2b)/b2b/login/page'
import RegisterPage from '@/app/[locale]/(b2b)/b2b/register/page'
import { isStrongPassword, passwordScore } from '@/lib/b2b/passwordRules'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import ru from '@/messages/ru.json'

const search = vi.hoisted(() => ({ value: '' }))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) =>
    createElement('a', { href }, children),
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search.value),
}))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('@/components/landing/design/font', () => ({ onest: { className: '' } }))
vi.mock('@/lib/b2b/authClient', () => ({}))
vi.mock('@/lib/b2b/api', () => ({ apiClient: {}, ApiError: class {} }))
vi.mock('@/lib/b2b/AuthContext', () => ({ useAuth: () => ({ refreshProfile: () => undefined }) }))

const render = (Page: () => ReactNode, locale: string, messages: unknown) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      {
        locale,
        messages: messages as Record<string, unknown>,
        timeZone: 'Asia/Bishkek',
        onError: (error: Error) => {
          throw error
        },
      } as never,
      createElement(Page)
    )
  )

const LOCALES = [
  ['ru', ru],
  ['en', en],
  ['ky', ky],
] as const

beforeEach(() => {
  search.value = ''
})

describe('sign-in and registration pages', () => {
  it.each(LOCALES)('have every text in %s', (locale, messages) => {
    expect(() => render(LoginPage, locale, messages)).not.toThrow()
    expect(() => render(ForgotPasswordPage, locale, messages)).not.toThrow()
    expect(() => render(RegisterPage, locale, messages)).not.toThrow()
    search.value = 'invite=ABC123'
    expect(() => render(RegisterPage, locale, messages)).not.toThrow()
  })

  it('asks a newcomer who they are first', () => {
    const html = render(RegisterPage, 'ru', ru)
    expect(html).toContain('Я специалист')
    expect(html).not.toContain('type="password"')
  })

  it('takes someone with an invite link straight to their details, with the three consents', () => {
    search.value = 'invite=ABC123'
    const html = render(RegisterPage, 'ru', ru)
    expect(html).not.toContain('Я специалист')
    expect(html).toContain('type="password"')
    for (const href of ['/legal/terms', '/legal/privacy', '/legal/parental-consent']) {
      expect(html).toContain(href)
    }
    // the consent is never ticked for them
    expect(html).not.toContain('checked=""')
  })
})

describe('new password rules', () => {
  it('asks for 8 characters with a letter and a digit, in any alphabet', () => {
    expect(isStrongPassword('abc12')).toBe(false)
    expect(isStrongPassword('abcdefgh')).toBe(false)
    expect(isStrongPassword('12345678')).toBe(false)
    expect(isStrongPassword('abcdefg1')).toBe(true)
    expect(isStrongPassword('пароль12')).toBe(true)
  })

  it('grades the meter', () => {
    expect(['', 'abc', 'abcdefg1', 'Abcdefg1', 'Abcdefghij1!'].map(passwordScore)).toEqual([
      0, 1, 2, 3, 4,
    ])
  })
})
