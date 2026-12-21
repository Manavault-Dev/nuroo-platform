import { createElement, type FC } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import ru from '@/messages/ru.json'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import { ChildrenFilterBar, JoinedMenu } from '@/components/b2b/children/ChildrenFilterBar'
import { EMPTY_FILTER, type ChildFilter } from '@/lib/b2b/childrenFilter'

const groups = [
  { id: 'o:1', name: 'Утро', color: '#f59e0b', count: 40 },
  { id: 'o:2', name: 'Вечер', color: null, count: 12 },
]

const render = (
  over: Partial<ChildFilter> = {},
  props: Record<string, unknown> = {},
  messages = ru,
  locale = 'ru'
) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider as unknown as FC<Record<string, unknown>>,
      { locale, messages },
      createElement(ChildrenFilterBar, {
        filter: { ...EMPTY_FILTER, ...over },
        onChange: vi.fn(),
        groups,
        withoutGroup: 5,
        shown: 52,
        total: 57,
        noDate: 0,
        ...props,
      })
    )
  )

const renderMenu = (over: Partial<ChildFilter> = {}) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider as unknown as FC<Record<string, unknown>>,
      { locale: 'ru', messages: ru },
      createElement(JoinedMenu, {
        filter: { ...EMPTY_FILTER, ...over },
        onChange: vi.fn(),
        defaultOpen: true,
      })
    )
  )

describe('children filter bar', () => {
  it('offers every group with how many children it holds, and those in none', () => {
    const html = render()
    expect(html).toContain('Все группы')
    expect(html).toMatch(/Утро[\s\S]*40/)
    expect(html).toMatch(/Вечер[\s\S]*12/)
    expect(html).toContain('Без группы')
  })

  it('marks the chosen group as pressed', () => {
    const html = render({ group: 'o:2' })
    expect(html).toMatch(/aria-pressed="true"[^>]*>(?:(?!<button)[\s\S])*Вечер/)
  })

  it('leaves out the group row when the centre has no groups, and the no-group chip when all are sorted', () => {
    expect(render({}, { groups: [], withoutGroup: 0 })).not.toContain('Все группы')
    expect(render({}, { withoutGroup: 0 })).not.toContain('Без группы')
  })

  it('keeps the periods in a menu, and shows the chosen one on its button', () => {
    expect(render()).not.toContain('В этом месяце')
    expect(render()).toContain('Поступил')
    expect(render({ joined: 'days30' })).toContain('Поступил: За 30 дней')
  })

  it('names the two days of a custom period on the button', () => {
    const html = render({ joined: 'custom', from: '2026-09-01', to: '2026-11-30' })
    expect(html).toMatch(/1 сент\.?[^<]*—[^<]*30 нояб/)
    expect(render({ joined: 'custom', from: '2026-09-01' })).toMatch(/С\s+1 сент/)
  })

  it('when open, lists the periods and marks the chosen one', () => {
    const html = renderMenu({ joined: 'year' })
    for (const name of ['Любое время', 'В этом месяце', 'За 30 дней', 'В этом году', 'Свои даты']) {
      expect(html).toContain(name)
    }
    expect(html).toMatch(/aria-pressed="true"[^>]*>В этом году/)
    expect(html).not.toContain('type="date"')
  })

  it('shows the two date fields once custom dates are chosen', () => {
    const html = renderMenu({ joined: 'custom', from: '2026-09-01', to: '2026-10-01' })
    expect(html.match(/type="date"/g)).toHaveLength(2)
    expect(html).toContain('value="2026-09-01"')
    expect(html).toContain('max="2026-10-01"')
  })

  it('shows the count and a reset only once something is set, and says who is hidden for lack of a date', () => {
    expect(render()).not.toContain('Сбросить')
    expect(render()).not.toContain('Найдено')
    const set = render({ joined: 'year' }, { noDate: 3 })
    expect(set).toContain('Найдено 52 из 57')
    expect(set).toContain('Сбросить')
    expect(set).toContain('3 ребёнка без даты поступления не показаны')
    expect(render({ group: 'none' }, { noDate: 3 })).not.toContain('без даты поступления')
  })

  it('has the search field, and a clear button only when something is typed', () => {
    expect(render()).toContain('Поиск учеников')
    expect(render({ query: 'ай' })).toContain('value="ай"')
    expect(render({ query: 'ай' })).toContain('aria-label="Сбросить"')
  })

  it('has every text in all three languages', () => {
    expect(render({}, {}, en as never, 'en')).toContain('All groups')
    expect(render({}, {}, ky as never, 'ky')).toContain('Бардык топтор')
  })
})
