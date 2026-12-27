import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import { PARENT_FAQ } from '@/components/landing/CentreSections'
import { AudienceCard } from '@/components/landing/design/AudienceCard'
import { Closing } from '@/components/landing/design/Closing'
import { DesignFaq } from '@/components/landing/design/Faq'
import { AppScreens } from '@/components/landing/design/parents/AppScreens'
import { CheckInBlock } from '@/components/landing/design/parents/CheckIn'
import { ParentsDesignHero } from '@/components/landing/design/parents/Hero'
import { HowItWorks } from '@/components/landing/design/parents/HowItWorks'
import { Nuri } from '@/components/landing/design/parents/Nuri'
import { Programs, programsFor } from '@/components/landing/design/parents/Programs'
import { TwoClicks } from '@/components/landing/design/parents/TwoClicks'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import ru from '@/messages/ru.json'

vi.mock('@/i18n/navigation', () => ({ Link: () => null }))
vi.mock('next/image', () => ({ default: () => null }))

const ParentsFaq = () =>
  createElement(DesignFaq, {
    namespace: 'landing.forParents.faq',
    numbers: PARENT_FAQ,
    titleKey: 'heading',
    number: null,
  })
const Specialists = () =>
  createElement(AudienceCard, { namespace: 'landing.design.family.specialists', href: '/' })
const ParentsClosing = () => createElement(Closing, { parents: true })

const BLOCKS = [
  ParentsDesignHero,
  AppScreens,
  CheckInBlock,
  TwoClicks,
  Programs,
  HowItWorks,
  Nuri,
  ParentsFaq,
  Specialists,
  ParentsClosing,
]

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
      ...(BLOCKS.map((Block, i) =>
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

  it('does not tie the product to one city, nor offer a parent the sales number', () => {
    const html = page('ru', ru)
    expect(html).not.toContain('Бишкек')
    expect(html).not.toContain('WhatsApp')
  })

  it('shows the programmes that fit the chosen age', () => {
    const keys = (from: number, to: number) => programsFor(from, to).map((p) => p.key)
    expect(keys(0, 99)).toEqual(['school', 'robots', 'english', 'art'])
    expect(keys(4, 7)).toEqual(['school', 'english', 'art'])
    expect(keys(8, 12)).toEqual(['robots', 'english', 'art'])
  })
})
