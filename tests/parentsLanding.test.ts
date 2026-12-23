import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import { Faq, PARENT_FAQ } from '@/components/landing/CentreSections'
import { ParentsHero } from '@/components/landing/ParentsHero'
import * as sections from '@/components/landing/ParentsSections'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import ru from '@/messages/ru.json'

vi.mock('@/components/landing/AppStoreButton', () => ({ AppStoreButton: () => null }))
vi.mock('@/components/landing/GooglePlayButton', () => ({ GooglePlayButton: () => null }))
vi.mock('@/i18n/navigation', () => ({ Link: () => null }))
vi.mock('next/image', () => ({ default: () => null }))

const ParentsFaq = () =>
  createElement(Faq, { namespace: 'landing.forParents.faq', numbers: PARENT_FAQ })

const page = (locale: string, messages: unknown) =>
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
      ...([ParentsHero, ...Object.values(sections), ParentsFaq].map((Block, i) =>
        createElement(Block as () => ReactNode, { key: i })
      ) as ReactNode[])
    )
  )

describe('home page for parents', () => {
  it.each([
    ['ru', ru],
    ['en', en],
    ['ky', ky],
  ])('has every text in %s', (locale, messages) => {
    expect(() => page(locale, messages)).not.toThrow()
  })

  it('promises nothing the app does not do', () => {
    const html = page('ru', ru).toLowerCase()
    for (const promise of ['напомин', 'google meet', 'check-in', 'sms', '24 ч', 'в норме']) {
      expect(html).not.toContain(promise)
    }
  })
})
