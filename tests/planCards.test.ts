import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { PlanCards } from '@/app/[locale]/(b2b)/b2b/billing/PlanCards'
import type { BillingCtx } from '@/app/[locale]/(b2b)/b2b/billing/useBillingPage'
import ru from '@/messages/ru.json'

const texts = (ns: Record<string, unknown>) => (key: string) => String(ns[key] ?? `?${key}`)

const render = (billingStatus: unknown = null) =>
  renderToStaticMarkup(
    createElement(PlanCards, {
      ctx: {
        billingStatus,
        currentOrg: { orgName: 'Test Center' },
        t: texts(ru.b2b.pages.billing),
        tPricing: texts(ru.landing.pricing),
      } as unknown as BillingCtx,
    })
  )

describe('plan cards in the cabinet', () => {
  it('shows no price and offers to write to us', () => {
    const html = render()
    expect(html).not.toContain('$')
    expect(html).not.toContain('>?')
    expect(html.match(/href="https:\/\/wa\.me\/996554119999\?text=/g)).toHaveLength(2)
    expect(html).toContain('mailto:contact@usenuroo.com')
    expect(html).toContain(encodeURIComponent('Test Center'))
  })

  it('marks the plan a paying subscriber already has', () => {
    const paid = render({ active: true, planId: 'growth', source: 'subscription' })
    expect(paid.split(ru.b2b.pages.billing.current)).toHaveLength(2)
    expect(render()).not.toContain(ru.b2b.pages.billing.current)
  })
})
