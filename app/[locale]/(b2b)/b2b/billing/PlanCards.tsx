'use client'

import { CheckCircle2, MessageCircle, Star } from 'lucide-react'
import { Analytics } from '@/lib/analytics'
import { SALES_EMAIL, SALES_PHONE_LABEL, salesWhatsAppLink } from '@/lib/contacts'
import type { BillingCtx } from './useBillingPage'

const PLANS = [
  {
    planId: 'starter',
    name: 'nurooName',
    subtitle: 'nurooSubtitle',
    value: 'nurooValueProp',
    intro: null,
    features: ['nF1', 'nF2', 'nF3', 'nF4', 'nF5', 'nF6', 'nF7', 'nF8', 'nF9', 'nF10', 'nF11'],
    card: 'border-gray-200 bg-white',
  },
  {
    planId: 'growth',
    name: 'businessName',
    subtitle: 'businessSubtitle',
    value: 'businessValueProp',
    intro: 'businessIntro',
    features: ['bF1', 'bF2', 'bF4', 'bF5', 'bF7', 'bF8', 'bF9', 'bF10', 'bF11'],
    card: 'border-teal-200 bg-teal-50/40',
  },
] as const

/**
 * What each plan gives and one way to get it: write to us. No prices and no card payment on
 * purpose — the price is not decided yet.
 */
export function PlanCards({ ctx }: { ctx: BillingCtx }) {
  const { billingStatus, currentOrg, t, tPricing } = ctx

  return (
    <div className="mt-6">
      <h3 className="mb-1 text-lg font-bold text-gray-900">{t('plansOverviewTitle')}</h3>
      <p className="mb-6 text-sm text-gray-600">
        {t('priceOnRequest')} WhatsApp {SALES_PHONE_LABEL} ·{' '}
        <a href={`mailto:${SALES_EMAIL}`} className="underline hover:text-gray-900">
          {SALES_EMAIL}
        </a>
      </p>
      <div className="grid max-w-4xl grid-cols-1 gap-6 lg:grid-cols-2">
        {PLANS.map((plan) => {
          const isCurrent =
            billingStatus?.active === true &&
            billingStatus.planId === plan.planId &&
            (billingStatus.source === 'subscription' || billingStatus.source === null)
          const firstMessage = `Nuroo: ${tPricing(plan.name)} — ${currentOrg?.orgName ?? ''}`
          return (
            <div
              key={plan.planId}
              className={`flex flex-col rounded-2xl border p-6 shadow-sm sm:p-8 ${plan.card}`}
            >
              <div className="mb-5">
                {isCurrent && (
                  <span className="mb-3 inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700">
                    <Star className="h-3 w-3" />
                    {t('current')}
                  </span>
                )}
                <h4 className="mb-1 text-xl font-bold text-gray-900">{tPricing(plan.name)}</h4>
                <p className="text-sm text-gray-500">{tPricing(plan.subtitle)}</p>
              </div>
              <p className="mb-6 text-sm leading-relaxed text-gray-600">{tPricing(plan.value)}</p>
              <ul className="mb-8 flex-1 space-y-2.5">
                {plan.intro && (
                  <li className="pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                    {tPricing(plan.intro)}
                  </li>
                )}
                {plan.features.map((key) => (
                  <li key={key} className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-teal-100">
                      <CheckCircle2 className="h-2.5 w-2.5 text-teal-600" />
                    </div>
                    <span className="text-sm text-gray-600">{tPricing(key)}</span>
                  </li>
                ))}
              </ul>
              <a
                href={salesWhatsAppLink(firstMessage)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => Analytics.pricingContactCta()}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700"
              >
                <MessageCircle className="h-4 w-4 flex-shrink-0" />
                {t('contactUs')}
              </a>
            </div>
          )
        })}
      </div>
    </div>
  )
}
