'use client'

import { Loader2, ArrowRight, Mail, MessageCircle, Clock, CheckCircle2, Info } from 'lucide-react'
import { salesWhatsAppLink } from '@/lib/contacts'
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
                  href={salesWhatsAppLink('Nuroo Subscription Request')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center justify-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  {t('contactNurooTeam')}
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}
