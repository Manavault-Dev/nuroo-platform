'use client'

import { Loader2, Building2, Star, CreditCard, AlertTriangle, ExternalLink } from 'lucide-react'
import { CurrentPlanCard } from './CurrentPlanCard'
import { ManualBillingSection } from './ManualBillingSection'
import { StripeBillingSection } from './StripeBillingSection'
import { useBillingPage } from './useBillingPage'

export default function BillingPage() {
  const ctx = useBillingPage()
  const {
    t,
    profile,
    isAdmin,
    isLoading,
    billingStatusLoading,
    openingPortal,
    error,
    currentOrg,
    stripeReturn,
    effectiveStripeStatus,
    handleOpenPortal,
  } = ctx

  if (isLoading) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl">
          {t('profileLoadError')}
        </div>
      </div>
    )
  }

  if (!profile.organizations?.length) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 px-4 py-3 rounded-xl">
          {t('organizationRequired')}
        </div>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 px-4 py-3 rounded-xl">
          {t('adminRequired')}
        </div>
      </div>
    )
  }

  if (!currentOrg) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl">
          {t('organizationNotFound')}
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-gray-900">{t('title')}</h2>
        <p className="text-gray-600 mt-2">{t('subtitle')}</p>
      </div>

      {/* Plan distinction banner */}
      <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
        <div className="flex items-start gap-3 bg-teal-50 border border-teal-200 rounded-xl p-4">
          <div className="bg-teal-100 rounded-xl p-2 shrink-0">
            <Star className="w-4 h-4 text-teal-600" />
          </div>
          <div>
            <p className="text-sm font-bold text-teal-900">Nuroo</p>
            <p className="text-xs text-teal-700 mt-0.5">
              {t('nurooLabel')} — {t('planDistinctionNuroo')}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3 bg-indigo-50 border border-indigo-200 rounded-xl p-4">
          <div className="bg-indigo-100 rounded-xl p-2 shrink-0">
            <Building2 className="w-4 h-4 text-indigo-600" />
          </div>
          <div>
            <p className="text-sm font-bold text-indigo-900">Nuroo Business</p>
            <p className="text-xs text-indigo-700 mt-0.5">
              {t('nurooBusinessLabel')} — {t('planDistinctionBusiness')}
            </p>
          </div>
        </div>
      </div>

      {/* Stripe return banners */}
      {stripeReturn === 'success' && (
        <div className="mb-6 flex items-center gap-3 bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-xl">
          <CreditCard className="w-5 h-5 shrink-0" />
          <span>{t('paymentSuccessMessage')}</span>
        </div>
      )}
      {stripeReturn === 'cancel' && (
        <div className="mb-6 flex items-center gap-3 bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{t('paymentCancelledMessage')}</span>
        </div>
      )}

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl">
          {error}
        </div>
      )}

      {/* past_due warning */}
      {effectiveStripeStatus === 'past_due' && !billingStatusLoading && (
        <div className="mb-6 flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 px-4 py-4 rounded-xl">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">{t('paymentFailed')}</p>
          </div>
          <button
            onClick={handleOpenPortal}
            disabled={openingPortal}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-60"
          >
            {openingPortal ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ExternalLink className="w-4 h-4" />
            )}
            {t('stripePortal')}
          </button>
        </div>
      )}

      <div className="max-w-7xl">
        <CurrentPlanCard ctx={ctx} />

        <ManualBillingSection ctx={ctx} />

        <StripeBillingSection ctx={ctx} />
      </div>
    </div>
  )
}
