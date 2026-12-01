'use client'

import { Loader2, Star, ArrowRight, AlertTriangle, CheckCircle2 } from 'lucide-react'
import type { BillingCtx } from './useBillingPage'

export function StripeBillingSection({ ctx }: { ctx: BillingCtx }) {
  const {
    billingMode,
    billingStatus,
    creatingCheckout,
    handleStripeCheckout,
    isStripeMode,
    t,
    tPricing,
  } = ctx

  return (
    <>
      {/* ── STRIPE BILLING MODE ── */}
      {isStripeMode && (
        <>
          <div className="mb-6">
            <h3 className="text-base font-semibold text-gray-700 mb-2">{t('upgradeplan')}</h3>
            {billingMode === 'stripe_test' && (
              <p className="text-xs text-amber-600 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                {t('stripeTestModeNotice')}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 max-w-4xl">
            {/* Nuroo — Stripe */}
            {(() => {
              const isCurrentStarter =
                billingStatus?.active === true &&
                billingStatus?.planId === 'starter' &&
                (billingStatus.source === 'subscription' || billingStatus.source === null)
              return (
                <div className="flex flex-col rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
                  <div className="mb-5">
                    {isCurrentStarter && (
                      <span className="inline-flex items-center gap-1 mb-3 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold">
                        <Star className="w-3 h-3" />
                        {t('current')}
                      </span>
                    )}
                    <h3 className="text-xl font-bold text-gray-900 mb-1">
                      {tPricing('nurooName')}
                    </h3>
                    <p className="text-sm text-gray-500">{tPricing('nurooSubtitle')}</p>
                  </div>
                  <p className="text-sm text-gray-600 leading-relaxed mb-6">
                    {tPricing('nurooValueProp')}
                  </p>
                  <div className="mb-7">
                    <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold mb-3">
                      {tPricing('trialBadge')}
                    </div>
                    <div className="flex items-end gap-1">
                      <span className="text-sm text-gray-400 pb-1.5">$</span>
                      <span className="text-5xl font-bold text-gray-900 tracking-tight leading-none">
                        15
                      </span>
                      <span className="text-sm text-gray-400 pb-1.5 ml-1">
                        / {tPricing('perMonth')}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-gray-400">{tPricing('afterTrialCaption')}</p>
                  </div>
                  <ul className="space-y-2.5 mb-8 flex-1">
                    {(
                      [
                        'nF1',
                        'nF2',
                        'nF3',
                        'nF4',
                        'nF5',
                        'nF6',
                        'nF7',
                        'nF8',
                        'nF9',
                        'nF10',
                        'nF11',
                      ] as const
                    ).map((key) => (
                      <li key={key} className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full bg-teal-100 flex items-center justify-center">
                          <CheckCircle2 className="w-2.5 h-2.5 text-teal-600" />
                        </div>
                        <span className="text-sm text-gray-600">{tPricing(key)}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={() => handleStripeCheckout('starter')}
                    disabled={creatingCheckout === 'starter' || isCurrentStarter}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold transition-colors ${
                      isCurrentStarter
                        ? 'bg-gray-100 text-gray-500 cursor-not-allowed'
                        : creatingCheckout === 'starter'
                          ? 'bg-teal-400 text-white cursor-wait'
                          : 'bg-teal-600 hover:bg-teal-700 text-white'
                    }`}
                  >
                    {creatingCheckout === 'starter' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {t('creatingPayment')}
                      </>
                    ) : isCurrentStarter ? (
                      t('current')
                    ) : (
                      <>
                        {t('startTrial')}
                        <ArrowRight className="w-4 h-4 flex-shrink-0" />
                      </>
                    )}
                  </button>
                  <p className="mt-2.5 text-center text-xs text-gray-400">
                    {tPricing('microCopy')}
                  </p>
                </div>
              )
            })()}

            {/* Nuroo Business — Stripe */}
            {(() => {
              const isCurrentGrowth =
                billingStatus?.active === true &&
                billingStatus?.planId === 'growth' &&
                (billingStatus.source === 'subscription' || billingStatus.source === null)
              return (
                <div className="flex flex-col rounded-2xl border border-teal-200 bg-teal-50/40 p-8 shadow-sm">
                  <div className="mb-5">
                    {isCurrentGrowth && (
                      <span className="inline-flex items-center gap-1 mb-3 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold">
                        <Star className="w-3 h-3" />
                        {t('current')}
                      </span>
                    )}
                    <h3 className="text-xl font-bold text-gray-900 mb-1">
                      {tPricing('businessName')}
                    </h3>
                    <p className="text-sm text-gray-500">{tPricing('businessSubtitle')}</p>
                  </div>
                  <p className="text-sm text-gray-600 leading-relaxed mb-6">
                    {tPricing('businessValueProp')}
                  </p>
                  <div className="mb-7">
                    <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold mb-3">
                      {tPricing('trialBadge')}
                    </div>
                    <div className="flex items-end gap-1">
                      <span className="text-sm text-gray-400 pb-1.5">$</span>
                      <span className="text-5xl font-bold text-gray-900 tracking-tight leading-none">
                        50
                      </span>
                      <span className="text-sm text-gray-400 pb-1.5 ml-1">
                        / {tPricing('perMonth')}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-gray-400">{tPricing('afterTrialCaption')}</p>
                  </div>
                  <ul className="space-y-2.5 mb-8 flex-1">
                    <li className="text-xs font-semibold text-gray-400 uppercase tracking-wide pb-1">
                      {tPricing('businessIntro')}
                    </li>
                    {(
                      ['bF1', 'bF2', 'bF4', 'bF5', 'bF7', 'bF8', 'bF9', 'bF10', 'bF11'] as const
                    ).map((key) => (
                      <li key={key} className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full bg-teal-100 flex items-center justify-center">
                          <CheckCircle2 className="w-2.5 h-2.5 text-teal-600" />
                        </div>
                        <span className="text-sm text-gray-600">{tPricing(key)}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={() => handleStripeCheckout('growth')}
                    disabled={creatingCheckout === 'growth' || isCurrentGrowth}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold transition-colors ${
                      isCurrentGrowth
                        ? 'bg-gray-100 text-gray-500 cursor-not-allowed'
                        : creatingCheckout === 'growth'
                          ? 'bg-teal-400 text-white cursor-wait'
                          : 'bg-teal-600 hover:bg-teal-700 text-white'
                    }`}
                  >
                    {creatingCheckout === 'growth' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {t('creatingPayment')}
                      </>
                    ) : isCurrentGrowth ? (
                      t('current')
                    ) : (
                      <>
                        {t('startTrial')}
                        <ArrowRight className="w-4 h-4 flex-shrink-0" />
                      </>
                    )}
                  </button>
                  <p className="mt-2.5 text-center text-xs text-gray-400">
                    {tPricing('microCopy')}
                  </p>
                </div>
              )
            })()}
          </div>
        </>
      )}
    </>
  )
}
