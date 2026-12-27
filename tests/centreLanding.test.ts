import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import { About, CentreFeatures, Faq, StartSteps } from '@/components/landing/CentreSections'
import { CENTRE_PRICE } from '@/components/landing/design/Tariffs'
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

  it('promises nothing the product does not do', () => {
    const html = page('ru', ru)
    for (const promise of ['SMS', '24 ч', 'напомин', 'Google Meet', 'в разработке', 'отзыв']) {
      expect(html.toLowerCase()).not.toContain(promise.toLowerCase())
    }
  })

  it.each([
    ['ru', ru],
    ['en', en],
    ['ky', ky],
  ])('answers the price question in %s with the price on the tariff card', (_locale, messages) => {
    const answer = messages.landing.design.faq.a1
    expect(answer).toContain(`$${CENTRE_PRICE.baseUsd}`)
    expect(answer).toContain(`$${CENTRE_PRICE.extraChildUsd}`)
    expect(answer).toContain(String(CENTRE_PRICE.includedChildren))
  })
})

describe('the WhatsApp button on a phone', () => {
  it('appears after the first screen and steps aside for a block with its own link', () => {
    const at = (top: number) => ({ top, bottom: top + 1500 })
    expect(stickyIsShown(0, 800, [at(5000)])).toBe(false)
    expect(stickyIsShown(900, 800, [at(4000)])).toBe(true)
    expect(stickyIsShown(4500, 800, [at(600)])).toBe(false)
    expect(stickyIsShown(6000, 800, [at(-900)])).toBe(false)
    expect(stickyIsShown(8000, 800, [at(-2900), at(2000)])).toBe(true)
    expect(stickyIsShown(8000, 800, [at(-2900), at(100)])).toBe(false)
    expect(stickyIsShown(900, 800, [null])).toBe(true)
  })
})
