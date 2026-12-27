import { createElement, type FC } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import ru from '@/messages/ru.json'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import { BookingSetupView } from '@/components/b2b/bookings/BookingSetupCard'
import type { BookingSetup } from '@/lib/b2b/bookingSetup'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: unknown }) =>
    createElement('a', { href }, children as never),
}))

const removed: BookingSetup = {
  isBookable: false,
  blockers: ['serviceOwnersRemoved', 'scheduleOwnersRemoved'],
  team: { activeSpecialists: 2, removedWithSetup: 2 },
  services: { active: 4, usable: 0, ownedByRemoved: 4 },
  schedule: { usable: 0, ownedByRemoved: 2, hasOpenSlot: false },
  marketplace: { isPublic: false, missing: ['description', 'contact', 'logo'] },
  specialistProfiles: { complete: 0, gaps: [{ id: 'me', missing: ['bio', 'avatar'] }] },
  completionPercent: 38,
}

const render = (setup: BookingSetup, role: 'admin' | 'specialist', messages = ru, locale = 'ru') =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider as unknown as FC<Record<string, unknown>>,
      { locale, messages },
      createElement(BookingSetupView, { setup, role, orgId: 'o1', uid: 'me', variant: 'page' })
    )
  )

describe('BookingSetupView', () => {
  it('shows an admin one next step with one button, and the rest as a quiet line', () => {
    const html = render(removed, 'admin')
    expect(html).toContain('Запись пока выключена')
    expect(html).toContain('Добавьте услуги для тех, кто работает сейчас')
    expect(html).toContain('Старые услуги (4)')
    expect(html).toContain('href="/b2b/bookings?orgId=o1&amp;tab=services"')
    // only the first step is a button
    expect(html.match(/<a /g)).toHaveLength(1)
    expect(html).toContain(
      'Потом: Расписание, Показ в каталоге, Профиль центра, Профили специалистов.'
    )
    // no percentages or progress bars
    expect(html).not.toContain('%')
    expect(html).not.toContain('progressbar')
  })

  it('shows a specialist only their own profile', () => {
    const html = render(removed, 'specialist')
    expect(html).toContain('Заполните свой профиль')
    expect(html).toContain('Не хватает: о себе, фото.')
    expect(html).not.toContain('Запись пока выключена')
    expect(html).not.toContain('Потом')
  })

  it('renders nothing when there is nothing to fix', () => {
    const ok: BookingSetup = {
      ...removed,
      isBookable: true,
      blockers: [],
      marketplace: { isPublic: true, missing: [] },
      specialistProfiles: { complete: 2, gaps: [] },
      completionPercent: 100,
    }
    expect(render(ok, 'admin')).toBe('')
  })

  it.each([
    ['en', en],
    ['ky', ky],
  ])('has every text in %s (no raw message keys on screen)', (locale, messages) => {
    const html = render(removed, 'admin', messages as typeof ru, locale)
    expect(html).not.toMatch(/bookingSetup|item\.|field\./)
    expect(render(removed, 'specialist', messages as typeof ru, locale)).not.toMatch(
      /bookingSetup|item\.|field\./
    )
  })
})
