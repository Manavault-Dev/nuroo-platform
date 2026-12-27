import { createElement as h, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import { AboutStep } from '@/components/b2b/onboarding/AboutStep'
import { HoursStep } from '@/components/b2b/onboarding/HoursStep'
import { CalendarStep } from '@/components/b2b/onboarding/CalendarStep'
import { DoneStep, type Readiness } from '@/components/b2b/onboarding/DoneStep'
import { InviteStep } from '@/components/b2b/onboarding/InviteStep'
import { DEFAULT_HOURS, type About } from '@/lib/b2b/onboarding'
import ru from '@/messages/ru.json'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'

vi.mock('@/lib/b2b/api', () => ({ apiClient: {} }))

const LOCALES = { ru, en, ky }
const noop = () => undefined

const render = (locale: keyof typeof LOCALES, screen: ReactElement) =>
  renderToStaticMarkup(
    h(NextIntlClientProvider, {
      locale,
      // The message files hold lists too, which the provider's type does not describe.
      messages: LOCALES[locale] as never,
      timeZone: 'Asia/Bishkek',
      // A missing text must fail the test, not show its key to a new customer.
      onError: (error: Error) => {
        throw error
      },
      children: screen,
    })
  )

const about: About = {
  kind: 'specialist',
  name: '',
  country: 'KG',
  centreType: 'development_center',
  photo: null,
  specialties: ['other'],
  customSpecialty: '',
  categories: [],
  price: '',
  duration: '',
  publish: true,
}

const aboutStep = (patch: Partial<About> = {}) =>
  h(AboutStep, {
    about: { ...about, ...patch },
    onChange: noop,
    errors: ['name', 'specialty', 'price', 'duration'],
    busy: false,
    canChooseKind: true,
    onSubmit: noop,
    onLater: noop,
    onInvite: noop,
  })

const done = (readiness: Readiness) =>
  h(DoneStep, {
    orgId: 'o1',
    specialist: true,
    readiness,
    hoursSummary: null,
    busy: false,
    onOpen: noop,
  })

describe.each(['ru', 'en', 'ky'] as const)('cabinet setup screens (%s)', (locale) => {
  it('has every text on every step', () => {
    render(locale, aboutStep())
    render(locale, aboutStep({ kind: 'development_center' }))
    render(
      locale,
      h(HoursStep, {
        hours: DEFAULT_HOURS,
        onChange: noop,
        error: 'break',
        busy: false,
        onSubmit: noop,
        onBack: noop,
        onLater: noop,
      })
    )
    render(locale, h(CalendarStep, { orgId: 'o1', failed: true, onDone: noop }))
    render(locale, h(InviteStep, { busy: false, onJoin: noop, onBack: noop }))
  })
})

describe('the last screen', () => {
  const base = { isBookable: false, hasSchedule: false, calendarConnected: false }

  it('promises bookings only when parents can really book', () => {
    const bookable = render('ru', done({ ...base, isPublic: true, isBookable: true }))
    expect(bookable).toContain('родители могут записываться')

    const hidden = render('ru', done({ ...base, isPublic: false }))
    expect(hidden).toContain('Профиль не опубликован')
    expect(hidden).not.toContain('Поделиться профилем')
  })

  it('claims nothing about the catalogue when it could not check', () => {
    const unknown = render('ru', done({ ...base, isPublic: null, hasSchedule: null }))
    expect(unknown).not.toContain('опубликован')
    expect(unknown).not.toContain('Расписание')
  })
})
