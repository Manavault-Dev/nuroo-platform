import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import { About, CentreFeatures, Faq, StartSteps } from '@/components/landing/CentreSections'
import { ParentsBand } from '@/components/landing/ParentsBand'
import { stickyIsShown } from '@/components/landing/StickyWhatsApp'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import ru from '@/messages/ru.json'

vi.mock('@/components/landing/AppStoreButton', () => ({ AppStoreButton: () => null }))
vi.mock('@/components/landing/GooglePlayButton', () => ({ GooglePlayButton: () => null }))
vi.mock('@/i18n/navigation', () => ({ Link: () => null }))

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
      ...([CentreFeatures, StartSteps, ParentsBand, About, Faq].map((Block) =>
        createElement(Block as () => ReactNode, { key: Block.name })
      ) as ReactNode[])
    )
  )

describe('home page for centres', () => {
  it.each([
    ['ru', ru],
    ['en', en],
    ['ky', ky],
  ])('has every text in %s', (locale, messages) => {
    expect(() => page(locale, messages)).not.toThrow()
  })

  it('promises nothing the product does not do, and names no price', () => {
    const html = page('ru', ru)
    for (const promise of ['SMS', '24 ч', 'напомин', 'Google Meet', 'в разработке', 'отзыв', '$']) {
      expect(html.toLowerCase()).not.toContain(promise.toLowerCase())
    }
  })
})

describe('the WhatsApp button on a phone', () => {
  it('appears after the first screen and leaves before the closing block', () => {
    expect(stickyIsShown(0, 800, 5000)).toBe(false)
    expect(stickyIsShown(900, 800, 4000)).toBe(true)
    expect(stickyIsShown(4500, 800, 600)).toBe(false)
    expect(stickyIsShown(6000, 800, -900)).toBe(false)
    expect(stickyIsShown(900, 800, null)).toBe(true)
  })
})
