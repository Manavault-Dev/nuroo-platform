'use client'

import { Loader2, Building2, TrendingUp, Users, CreditCard, RefreshCw, Clock } from 'lucide-react'
import { BillingBadge, type BillingBadgeKey } from '@/components/ui/BillingBadge'
import type { BillingCtx } from './useBillingPage'

export function CurrentPlanCard({ ctx }: { ctx: BillingCtx }) {
  const {
    billingStatus,
    billingStatusLoading,
    cancelAtPeriodEndDate,
    cancellingSubscription,
    currentOrg,
    effectiveStripeStatus,
    handleCancelSubscription,
    handleOpenPortal,
    handleResumeSubscription,
    hasStripeCustomer,
    isManualMode,
    openingPortal,
    resumingSubscription,
    statusLabel,
    stripeStatusBadge,
    t,
    trialEndDate,
  } = ctx

  // The page only shows this card once an organization is chosen.
  if (!currentOrg) return null

  return (
    <>
      {/* Current plan status card */}
      <div className="mb-8 bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-start space-x-4 flex-1 min-w-0">
            <div className="bg-primary-100 p-3 rounded-xl shrink-0">
              <Building2 className="w-7 h-7 text-primary-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap mb-1">
                <h3 className="text-lg font-semibold text-gray-900 truncate">
                  {currentOrg.orgName}
                </h3>
                {billingStatus?.badge && !billingStatusLoading && (
                  <BillingBadge
                    badge={billingStatus.badge as BillingBadgeKey}
                    trialEndsAt={billingStatus.trial?.expiresAt}
                  />
                )}
                {!billingStatusLoading && stripeStatusBadge()}
              </div>
              <p className="text-sm text-gray-500">
                {t('currentPlan')}:{' '}
                <span className="font-medium text-gray-800">{statusLabel()}</span>
              </p>

              {/* Trial end date */}
              {effectiveStripeStatus === 'trialing' && trialEndDate && !billingStatusLoading && (
                <p className="mt-1 text-sm text-blue-600">
                  {t('trialEndsOn', { date: trialEndDate })}
                </p>
              )}

              {/* Expired / payment required alert */}
              {billingStatus &&
                !billingStatus.active &&
                !isManualMode &&
                effectiveStripeStatus !== 'past_due' && (
                  <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
                    {billingStatus.error ?? t('subscriptionRequired')}
                    <span className="font-semibold"> {t('upgradeToUnlock')}</span>
                  </div>
                )}

              {/* Cancellation scheduled — access continues until the paid period ends */}
              {billingStatus?.billing?.cancelAtPeriodEnd && !billingStatusLoading && (
                <div className="mt-3 flex flex-wrap items-center gap-3 p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span className="flex-1 min-w-[200px]">
                    {cancelAtPeriodEndDate
                      ? t('cancelScheduledMessage', { date: cancelAtPeriodEndDate })
                      : t('cancelScheduledMessageNoDate')}
                  </span>
                  <button
                    onClick={handleResumeSubscription}
                    disabled={resumingSubscription}
                    className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-white border border-amber-300 text-amber-800 rounded-xl text-sm font-medium hover:bg-amber-100 transition-colors disabled:opacity-60"
                  >
                    {resumingSubscription ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    {t('keepSubscription')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Manage subscription button for Stripe customers */}
          {hasStripeCustomer &&
            (effectiveStripeStatus === 'active' ||
              effectiveStripeStatus === 'trialing' ||
              effectiveStripeStatus === 'past_due' ||
              effectiveStripeStatus === 'canceled' ||
              effectiveStripeStatus === 'cancelled') && (
              <button
                onClick={handleOpenPortal}
                disabled={openingPortal}
                className="shrink-0 flex items-center gap-2 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-60"
              >
                {openingPortal ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CreditCard className="w-4 h-4" />
                )}
                {t('stripePortal')}
              </button>
            )}

          {/* Cancel subscription — schedules cancel_at_period_end, access continues
                until the paid period ends. Hidden once already scheduled (the banner
                above offers "keep my plan" / resume instead). */}
          {hasStripeCustomer &&
            !billingStatus?.billing?.cancelAtPeriodEnd &&
            (effectiveStripeStatus === 'active' ||
              effectiveStripeStatus === 'trialing' ||
              effectiveStripeStatus === 'past_due') && (
              <button
                onClick={handleCancelSubscription}
                disabled={cancellingSubscription}
                className="shrink-0 flex items-center gap-2 px-4 py-2.5 text-red-600 rounded-xl text-sm font-medium hover:bg-red-50 transition-colors disabled:opacity-60"
              >
                {cancellingSubscription ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {t('cancelSubscription')}
              </button>
            )}
        </div>

        {/* Reactivate prompt for canceled */}
        {(effectiveStripeStatus === 'canceled' || effectiveStripeStatus === 'cancelled') &&
          !billingStatusLoading && (
            <div className="mt-4 flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-700">
              <RefreshCw className="w-4 h-4 shrink-0 text-gray-400" />
              <span>{t('subscriptionRequired')}</span>
            </div>
          )}

        {/* Usage meters */}
        {billingStatus?.usage && !billingStatusLoading && (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Children */}
            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <TrendingUp className="w-4 h-4 text-primary-500" />
                  {t('usageChildren')}
                </div>
                <span className="text-sm font-semibold text-gray-900">
                  {billingStatus.usage.children}
                  {billingStatus.usage.childrenLimit !== null
                    ? ` / ${billingStatus.usage.childrenLimit}`
                    : ' / ∞'}
                </span>
              </div>
              {billingStatus.usage.childrenLimit !== null && (
                <div className="w-full bg-gray-200 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      billingStatus.usage.children >= billingStatus.usage.childrenLimit
                        ? 'bg-red-500'
                        : billingStatus.usage.children >= billingStatus.usage.childrenLimit * 0.8
                          ? 'bg-amber-400'
                          : 'bg-primary-500'
                    }`}
                    style={{
                      width: `${Math.min(100, (billingStatus.usage.children / billingStatus.usage.childrenLimit) * 100)}%`,
                    }}
                  />
                </div>
              )}
              {billingStatus.usage.childrenLimit !== null &&
                billingStatus.usage.children >= billingStatus.usage.childrenLimit && (
                  <p className="mt-1.5 text-xs text-red-600 font-medium">{t('limitReached')}</p>
                )}
            </div>

            {/* Specialists */}
            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <Users className="w-4 h-4 text-primary-500" />
                  {t('usageSpecialists')}
                </div>
                <span className="text-sm font-semibold text-gray-900">
                  {billingStatus.usage.specialists}
                  {billingStatus.usage.specialistsLimit !== null
                    ? ` / ${billingStatus.usage.specialistsLimit}`
                    : ' / ∞'}
                </span>
              </div>
              {billingStatus.usage.specialistsLimit !== null && (
                <div className="w-full bg-gray-200 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      billingStatus.usage.specialists >= billingStatus.usage.specialistsLimit
                        ? 'bg-red-500'
                        : billingStatus.usage.specialists >=
                            billingStatus.usage.specialistsLimit * 0.8
                          ? 'bg-amber-400'
                          : 'bg-primary-500'
                    }`}
                    style={{
                      width: `${Math.min(100, (billingStatus.usage.specialists / billingStatus.usage.specialistsLimit) * 100)}%`,
                    }}
                  />
                </div>
              )}
              {billingStatus.usage.specialistsLimit !== null &&
                billingStatus.usage.specialists >= billingStatus.usage.specialistsLimit && (
                  <p className="mt-1.5 text-xs text-red-600 font-medium">{t('limitReached')}</p>
                )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
