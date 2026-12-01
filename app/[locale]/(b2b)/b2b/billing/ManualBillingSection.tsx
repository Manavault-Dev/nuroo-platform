'use client'

import { Loader2, ArrowRight, Mail, Clock, CheckCircle2, Info } from 'lucide-react'
import type { BillingCtx } from './useBillingPage'

export function ManualBillingSection({ ctx }: { ctx: BillingCtx }) {
  const {
    billingStatus,
    canStartManualTrial,
    formatDate,
    handleStartTrial,
    hasManualActiveBilling,
    isManualMode,
    manualPlanEndDate,
    shouldShowManualContact,
    startingTrial,
    t,
    tPricing,
    trialStarted,
  } = ctx

  return (
    <>
      {/* ── MANUAL BILLING MODE ── */}
      {isManualMode && (
        <div className="space-y-6">
          {canStartManualTrial && (
            <div className="bg-white border border-primary-100 rounded-2xl p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="bg-primary-100 p-3 rounded-xl shrink-0">
                    <Clock className="w-6 h-6 text-primary-600" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-gray-900 mb-1">
                      {t('manualTrialTitle')}
                    </h3>
                    <p className="text-sm text-gray-600 max-w-3xl">{t('manualTrialDescription')}</p>
                  </div>
                </div>
                <button
                  onClick={handleStartTrial}
                  disabled={startingTrial}
                  className="inline-flex shrink-0 items-center justify-center gap-2 px-4 py-2.5 bg-primary-600 text-white rounded-2xl min-h-[44px] shadow-md shadow-primary-600/20 text-sm font-semibold hover:bg-primary-700 transition-colors disabled:opacity-60"
                >
                  {startingTrial ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {t('startFreeTrial')}
                </button>
              </div>
            </div>
          )}

          {trialStarted && (
            <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-xl p-4">
              <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
              <p className="text-sm text-green-800 font-medium">{t('trialStartedSuccess')}</p>
            </div>
          )}

          {billingStatus?.billingStatus === 'trialing' && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-blue-900 mb-1">
                    {t('trialActiveTitle')}
                  </p>
                  {(billingStatus.trialEndsAt ?? billingStatus.billing?.trialEndsAt) && (
                    <p className="text-sm text-blue-700">
                      {t('trialEndsOn', {
                        date:
                          formatDate(
                            billingStatus.trialEndsAt ?? billingStatus.billing?.trialEndsAt,
                            {
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            }
                          ) ?? '',
                      })}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {hasManualActiveBilling && (
            <div className="bg-teal-50 border border-teal-200 rounded-xl p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-teal-900 mb-1">
                    {t('manualActiveTitle')}
                  </p>
                  {manualPlanEndDate ? (
                    <p className="text-sm text-teal-700">
                      {t('activeUntil', {
                        date:
                          formatDate(manualPlanEndDate, {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          }) ?? '',
                      })}
                    </p>
                  ) : (
                    <p className="text-sm text-amber-700">{t('activeUntilMissing')}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {shouldShowManualContact && (
            <div className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="bg-gray-100 p-3 rounded-xl shrink-0">
                    <Mail className="w-6 h-6 text-gray-600" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-gray-900 mb-1">
                      {t('contactToSubscribeTitle')}
                    </h3>
                    <p className="text-sm text-gray-600 max-w-3xl">
                      {t('trialExpiredDescription')}
                    </p>
                  </div>
                </div>
                <a
                  href="mailto:contact@usenuroo.com?subject=Nuroo%20Subscription%20Request"
                  className="inline-flex shrink-0 items-center justify-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  {t('contactNurooTeam')}
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          )}

          {/* Plans overview (informational only — no checkout button) */}
          <div>
            <h3 className="text-lg font-bold text-gray-900 mb-6">{t('plansOverviewTitle')}</h3>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 max-w-4xl">
              {/* Nuroo */}
              <div className="flex flex-col rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
                <div className="mb-5">
                  <h3 className="text-xl font-bold text-gray-900 mb-1">{tPricing('nurooName')}</h3>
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
                <a
                  href="mailto:contact@usenuroo.com?subject=Nuroo%20Subscription%20Request"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
                >
                  {t('contactUs')}
                  <ArrowRight className="w-4 h-4 flex-shrink-0" />
                </a>
                <p className="mt-2.5 text-center text-xs text-gray-400">{tPricing('microCopy')}</p>
              </div>

              {/* Nuroo Business */}
              <div className="flex flex-col rounded-2xl border border-teal-200 bg-teal-50/40 p-8 shadow-sm">
                <div className="mb-5">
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
                  {(['bF1', 'bF2', 'bF4', 'bF5', 'bF7', 'bF8', 'bF9', 'bF10', 'bF11'] as const).map(
                    (key) => (
                      <li key={key} className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full bg-teal-100 flex items-center justify-center">
                          <CheckCircle2 className="w-2.5 h-2.5 text-teal-600" />
                        </div>
                        <span className="text-sm text-gray-600">{tPricing(key)}</span>
                      </li>
                    )
                  )}
                </ul>
                <a
                  href="mailto:contact@usenuroo.com?subject=Nuroo%20Subscription%20Request"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
                >
                  {t('contactUs')}
                  <ArrowRight className="w-4 h-4 flex-shrink-0" />
                </a>
                <p className="mt-2.5 text-center text-xs text-gray-400">{tPricing('microCopy')}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
