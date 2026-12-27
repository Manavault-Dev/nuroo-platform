import { createElement, type FC } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import ru from '@/messages/ru.json'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import type { AttendanceGroup } from '@/lib/b2b/api'
import { marksOf } from '@/lib/b2b/attendance'
import { GroupBody } from '@/components/b2b/attendance/GroupBody'

const group = (
  statuses: Array<'present' | null>,
  markedAt: string | null = null
): AttendanceGroup => ({
  key: 'g',
  name: 'Ромашки',
  color: null,
  ownerName: null,
  markedAt,
  children: statuses.map((status, i) => ({
    childId: `c${i}`,
    name: `Ребёнок ${i}`,
    status,
    vacation: null,
  })),
})

const render = (g: AttendanceGroup, locale: 'ru' | 'en' | 'ky' = 'ru', messages = ru) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider as unknown as FC<Record<string, unknown>>,
      { locale, messages },
      createElement(GroupBody, {
        group: g,
        marks: marksOf(g.children),
        saving: false,
        justSaved: false,
        onTap: vi.fn(),
        onAllPresent: vi.fn(),
        onSave: vi.fn(),
        onVacation: vi.fn(),
      })
    )
  )

describe('a group nobody has marked', () => {
  const html = render(group([null, null, null]))

  it('shows every child as not marked, not as present', () => {
    expect(html.match(/>Не отмечен</g)?.length).toBe(3)
    expect(html).not.toContain('>Пришёл<')
  })

  it('offers one tap for "everyone is here" and says unmarked ones are not counted', () => {
    expect(html).toContain('Все пришли (3)')
    expect(html).toContain('Без отметки: 3')
  })

  it('has nothing to save yet', () => {
    const saveButton = html.slice(html.lastIndexOf('<button'))
    expect(saveButton).toContain('disabled')
    expect(saveButton).toContain('Сохранить')
  })
})

describe('a group where everyone is marked', () => {
  it('has no "everyone is here" button and no unmarked note', () => {
    const html = render(group(['present', 'present']))
    expect(html).not.toContain('Все пришли (')
    expect(html).not.toContain('Без отметки')
  })
})

describe('texts', () => {
  it.each([
    ['en', en],
    ['ky', ky],
  ] as const)('have no raw keys in %s', (locale, messages) => {
    const html = render(group([null, 'present']), locale, messages as typeof ru)
    expect(html).not.toContain('b2b.pages.attendance')
  })
})
