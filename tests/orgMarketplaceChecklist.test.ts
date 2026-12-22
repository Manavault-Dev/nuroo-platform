import { createElement, type FC } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import ru from '@/messages/ru.json'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import { orgMarketplaceChecklist, orgFieldDomId } from '@/lib/b2b/orgMarketplaceChecklist'
import { MarketplaceChecklistCard } from '@/app/[locale]/(b2b)/b2b/organization/MarketplaceChecklistCard'
import type { OrganizationCtx } from '@/app/[locale]/(b2b)/b2b/organization/useOrganizationPage'

const empty = {
  description: '',
  city: '',
  address: '',
  contactPhone: '',
  whatsappNumber: '',
  logoUrl: '',
  categories: [] as string[],
}

describe('orgMarketplaceChecklist', () => {
  it('starts with nothing done and points at the quickest step', () => {
    const list = orgMarketplaceChecklist(empty)
    expect(list.doneCount).toBe(0)
    expect(list.total).toBe(6)
    expect(list.percent).toBe(0)
    expect(list.next).toBe('categories')
  })

  it('ticks items off as they are filled, blanks and spaces do not count', () => {
    const list = orgMarketplaceChecklist({
      ...empty,
      categories: ['speech'],
      city: '  Бишкек ',
      address: '   ',
    })
    expect(list.items.filter((i) => i.done).map((i) => i.id)).toEqual(['categories', 'city'])
    expect(list.next).toBe('address')
    expect(list.percent).toBe(33)
  })

  it('accepts either a phone or a WhatsApp number as the contact', () => {
    expect(
      orgMarketplaceChecklist({ ...empty, whatsappNumber: '+996700000000' }).items
    ).toContainEqual({
      id: 'contact',
      done: true,
    })
    expect(
      orgMarketplaceChecklist({ ...empty, contactPhone: '+996700000000' }).items
    ).toContainEqual({
      id: 'contact',
      done: true,
    })
  })

  it('is complete when all six are filled', () => {
    const list = orgMarketplaceChecklist({
      description: 'Центр развития',
      city: 'Бишкек',
      address: 'ул. Ленина 1',
      contactPhone: '+996700000000',
      whatsappNumber: '',
      logoUrl: 'https://x/y.png',
      categories: ['speech'],
    })
    expect(list.next).toBeNull()
    expect(list.percent).toBe(100)
  })

  it('has a field id per item for the jump-to-field buttons', () => {
    expect(orgFieldDomId('logo')).toBe('org-field-logo')
  })
})

const ctxOf = (over: Record<string, unknown>) =>
  ({
    ...empty,
    isPublicMarketplaceEnabled: false,
    setIsPublicMarketplaceEnabled: vi.fn(),
    currentOrg: { isPublicMarketplaceEnabled: false },
    saving: false,
    ...over,
  }) as unknown as OrganizationCtx

const render = (locale: 'ru' | 'en' | 'ky', messages: typeof ru, ctx: OrganizationCtx) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider as unknown as FC<Record<string, unknown>>,
      { locale, messages },
      createElement(MarketplaceChecklistCard, { ctx })
    )
  )

describe('MarketplaceChecklistCard', () => {
  it('tells a hidden organization what to do, with a button to show it', () => {
    const html = render('ru', ru, ctxOf({}))
    expect(html).toContain('Родители вас пока не видят')
    expect(html).toContain('Показать в маркетплейсе')
    expect(html).toContain('Заполнено 0 из 6')
    expect(html).toContain('Выбрать направления')
  })

  it('offers save once the switch was flipped but not saved', () => {
    const html = render('ru', ru, ctxOf({ isPublicMarketplaceEnabled: true }))
    expect(html).toContain('Сохранить и показать')
    expect(html).toContain('form="org-form"')
  })

  it('says everything is fine for a complete, visible profile', () => {
    const html = render(
      'ru',
      ru,
      ctxOf({
        isPublicMarketplaceEnabled: true,
        currentOrg: { isPublicMarketplaceEnabled: true },
        description: 'a',
        city: 'b',
        address: 'c',
        contactPhone: 'd',
        logoUrl: 'e',
        categories: ['f'],
      })
    )
    expect(html).toContain('Вы в каталоге, профиль заполнен')
    expect(html).toContain('Скрыть из каталога')
  })

  it.each([
    ['en', en],
    ['ky', ky],
  ] as const)('has no raw keys in %s', (locale, messages) => {
    const html = render(locale, messages as typeof ru, ctxOf({}))
    expect(html).not.toMatch(/b2b\.pages\.organization\.checklist/)
    expect(html).not.toContain('checklist.')
  })
})
