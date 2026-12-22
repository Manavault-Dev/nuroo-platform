import { createElement, type FC } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import ru from '@/messages/ru.json'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'
import { PastPaymentsModal } from '@/components/b2b/payments/PastPaymentsModal'
import type { Invoice } from '@/lib/b2b/api'

vi.mock('@/components/ui/Modal', () => ({
  Modal: ({ children }: { children: unknown }) => createElement('div', null, children as never),
  ModalHeader: ({ title }: { title: string }) => createElement('h2', null, title),
  ModalBody: ({ children }: { children: unknown }) => createElement('div', null, children as never),
  ModalFooter: ({ children }: { children: unknown }) =>
    createElement('footer', null, children as never),
}))

// the case from the founder's screen: a plan that began this month, so no past month has a charge
const december = {
  id: 'fee_c1_2026-12',
  childId: 'c1',
  status: 'pending',
  amount: 25000,
  paidAmount: 0,
  dueDate: '2026-12-10',
  periodStart: '2026-12-01',
  sourceType: 'monthly_tuition',
} as unknown as Invoice

const render = (messages = ru, locale = 'ru', props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider as unknown as FC<Record<string, unknown>>,
      { locale, messages },
      createElement(PastPaymentsModal, {
        orgId: 'o1',
        childId: 'c1',
        name: 'Адам Даиров',
        today: '2026-12-05',
        invoices: [december],
        planFrom: '2026-12',
        planAmount: 25000,
        admission: '2025-09-01',
        onClose: vi.fn(),
        onDone: vi.fn(),
        ...props,
      })
    )
  )

describe('PastPaymentsModal', () => {
  it('shows every past month at once, ready to tick, with the usual amount filled in', () => {
    const html = render()
    // admitted in September 2025, plan began this month: Sep 2025 .. Nov 2026, no add-to-list step
    expect(html).toContain('сентябрь 2025')
    expect(html).toContain('ноябрь 2026')
    expect(html).not.toContain('декабрь 2026')
    expect(html).not.toContain('Добавить в список')
    expect(html.match(/type="checkbox"/g)).toHaveLength(15)
    expect(html).toContain('value="25000"')
    expect(html).toContain('Отметьте месяцы')
    expect(html).toContain('Отметить все')
    // a known admission means no "another year back" link
    expect(html).not.toContain('ещё год раньше')
  })

  it('goes back a year and offers another when the admission is not known', () => {
    const html = render(ru, 'ru', { admission: null })
    expect(html.match(/type="checkbox"/g)).toHaveLength(12)
    expect(html).toContain('Показать ещё год раньше')
  })

  it('shows what is left of an existing charge, and months already paid as done', () => {
    const october = {
      ...december,
      id: 'fee_c1_2026-10',
      periodStart: '2026-10-01',
      dueDate: '2026-10-10',
    }
    const november = {
      ...december,
      id: 'fee_c1_2026-11',
      periodStart: '2026-11-01',
      dueDate: '2026-11-10',
      status: 'paid',
      paidAmount: 25000,
    }
    const html = render(ru, 'ru', {
      admission: '2026-09-01',
      planFrom: '2026-09',
      invoices: [october, november, december],
    })
    expect(html).toContain('Оплачено')
    expect(html).toContain('disabled=""')
  })

  it('works for a child with no plan', () => {
    const html = render(ru, 'ru', {
      planFrom: null,
      planAmount: null,
      invoices: [],
      admission: null,
    })
    expect(html.match(/type="checkbox"/g)).toHaveLength(12)
  })

  it('says there is nothing to enter when the child was admitted this month', () => {
    expect(render(ru, 'ru', { admission: '2026-12-01', planFrom: null })).toContain(
      'Прошлых месяцев пока нет'
    )
  })

  it.each([
    ['en', en],
    ['ky', ky],
  ])('has every text in %s (no raw message keys on screen)', (locale, messages) => {
    expect(render(messages as typeof ru, locale)).not.toMatch(/childProfile|finance\.past|past\./)
  })
})
