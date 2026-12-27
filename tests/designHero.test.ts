import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import { DesignAbout } from '@/components/landing/design/About'
import { AudienceCard } from '@/components/landing/design/AudienceCard'
import { Cabinet } from '@/components/landing/design/Cabinet'
import { CentreHero } from '@/components/landing/design/CentreHero'
import { Closing } from '@/components/landing/design/Closing'
import { DesignFaq } from '@/components/landing/design/Faq'
import { HowFound } from '@/components/landing/design/HowFound'
import { passProgress, revealProgress } from '@/components/landing/design/motion'
import { centrePriceUsd, Tariffs } from '@/components/landing/design/Tariffs'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import ru from '@/messages/ru.json'

vi.mock('@/i18n/navigation', () => ({ Link: () => null }))

describe('the new design of the page for centres', () => {
  it.each([
    ['ru', ru],
    ['en', en],
    ['ky', ky],
  ])('has every text in %s', (locale, messages) => {
    const render = () =>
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
          createElement(CentreHero),
          createElement(HowFound),
          createElement(Cabinet),
          createElement(Tariffs),
          createElement(DesignFaq),
          createElement(DesignAbout),
          createElement(AudienceCard),
          createElement(Closing)
        )
      )

    expect(render).not.toThrow()
  })

  it('charges a centre a base for 50 children and a dollar for each one more', () => {
    expect([1, 50, 51, 80].map(centrePriceUsd)).toEqual([50, 50, 51, 80])
  })
})

describe('the scroll animations', () => {
  const block = { top: 2000, viewport: 800, range: 260, maxScroll: 5000 }

  it('runs from the moment a block meets the bottom of the screen', () => {
    const at = (scrollY: number) => revealProgress({ ...block, scrollY })
    expect([0, 1200, 1330, 1460, 3000].map(at)).toEqual([0, 0, 0.5, 1, 1])
    expect(revealProgress({ ...block, delay: 40, scrollY: 1240 })).toBe(0)
  })

  it('never leaves the end of a page half faded', () => {
    expect(revealProgress({ ...block, maxScroll: 1300, scrollY: 1300 })).toBe(1)
    expect(revealProgress({ ...block, maxScroll: 1100, scrollY: 1100 })).toBe(1)
  })

  it('follows a picture across the whole screen', () => {
    const at = (scrollY: number) => passProgress({ top: 2000, height: 400, viewport: 800, scrollY })
    expect([1200, 1800, 2400].map(at)).toEqual([0, 0.5, 1])
  })
})
