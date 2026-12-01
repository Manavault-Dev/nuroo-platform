'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useRouter } from '@/i18n/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient } from '@/lib/b2b/api'
import { Analytics } from '@/lib/analytics'
import { CreditCard } from 'lucide-react'
import type { BillingMode } from '@/lib/b2b/api'
import { useAlert } from '@/components/ui/AlertDialog'
import { BillingStatus, DateLike, parseDateLike } from './billingHelpers'

export function useBillingPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const t = useTranslations('b2b.pages.billing')
  const tPricing = useTranslations('landing.pricing')
  const locale = useLocale()
  const { profile, orgId: currentOrgId, isAdmin, isLoading } = usePageAuth()
  const [billingStatus, setBillingStatus] = useState<BillingStatus | null>(null)
  const [billingStatusLoading, setBillingStatusLoading] = useState(true)
  const [billingStatusOrgId, setBillingStatusOrgId] = useState<string | null>(null)
  const [creatingCheckout, setCreatingCheckout] = useState<string | null>(null)
  const [startingTrial, setStartingTrial] = useState(false)
  const [trialStarted, setTrialStarted] = useState(false)
  const [openingPortal, setOpeningPortal] = useState(false)
  const [cancellingSubscription, setCancellingSubscription] = useState(false)
  const [resumingSubscription, setResumingSubscription] = useState(false)
  const [error, setError] = useState('')
  const { confirm } = useAlert()
  const currentOrg =
    profile?.organizations.find((org) => org.orgId === currentOrgId) ?? profile?.organizations[0]

  const numberLocale =
    locale === 'en' ? 'en-US' : locale === 'ru' ? 'ru-RU' : locale === 'ky' ? 'ky-KG' : 'en-US'
  const formatDate = (value: DateLike, options?: Intl.DateTimeFormatOptions): string | null =>
    parseDateLike(value)?.toLocaleDateString(numberLocale, options) ?? null

  const stripeReturn = searchParams?.get('stripe')

  useEffect(() => {
    if (!isLoading && !profile) router.push('/b2b/login')
  }, [isLoading, profile, router])

  useEffect(() => {
    if (!currentOrgId) {
      setBillingStatus(null)
      setBillingStatusOrgId(null)
      setBillingStatusLoading(false)
      return
    }
    let cancelled = false
    setBillingStatus(null)
    setBillingStatusOrgId(null)
    setBillingStatusLoading(true)
    const loadStatus = async () => {
      try {
        const statusRes = await apiClient.getBillingStatus(currentOrgId)
        if (cancelled) return
        if (statusRes?.ok !== false) {
          // Free early access replaces the organization's own (possibly long
          // expired) trial, so none of its trial fields may show through.
          const earlyAccess = statusRes?.source === 'early_access'
          setBillingStatus({
            active: statusRes?.active ?? false,
            planId: statusRes?.planId ?? statusRes?.billing?.plan ?? null,
            source: statusRes?.source ?? null,
            billingStatus: (earlyAccess
              ? 'early_access'
              : (statusRes?.billing?.status ??
                statusRes?.billingStatus)) as BillingStatus['billingStatus'],
            badge: statusRes?.badge ?? null,
            expiresAt: statusRes?.expiresAt ?? statusRes?.billing?.currentPeriodEnd ?? null,
            usage: statusRes?.usage ?? null,
            features: statusRes?.features ?? null,
            trial: earlyAccess ? null : (statusRes?.trial ?? null),
            stripeStatus: statusRes?.stripeStatus ?? null,
            stripeCustomerId: statusRes?.stripeCustomerId,
            trialEndsAt: earlyAccess
              ? null
              : (statusRes?.trialEndsAt ?? statusRes?.billing?.trialEndsAt ?? null),
            currentPeriodEnd:
              statusRes?.currentPeriodEnd ?? statusRes?.billing?.currentPeriodEnd ?? null,
            billingMode: statusRes?.billingMode,
            billing: statusRes?.billing,
          })
        }
      } catch {
        // optional
      } finally {
        if (!cancelled) {
          setBillingStatusOrgId(currentOrgId)
          setBillingStatusLoading(false)
        }
      }
    }
    loadStatus()
    return () => {
      cancelled = true
    }
  }, [currentOrgId])

  useEffect(() => {
    if (!isLoading && profile) {
      if (!profile.organizations?.length) {
        router.push('/b2b/onboarding')
        return
      }
      if (!isAdmin) {
        router.push(
          profile.organizations[0] ? `/b2b?orgId=${profile.organizations[0].orgId}` : '/b2b'
        )
      }
    }
  }, [isLoading, profile, isAdmin, router])

  useEffect(() => {
    Analytics.billingPageOpened()
  }, [])

  const effectiveStripeStatus = billingStatus?.stripeStatus ?? billingStatus?.billingStatus

  const handleStripeCheckout = async (planId: 'starter' | 'growth' | 'enterprise') => {
    if (!currentOrgId) {
      setError(t('missingOrgId'))
      return
    }
    setCreatingCheckout(planId)
    setError('')
    Analytics.paymentStarted({ planId })
    try {
      const result = await apiClient.createStripeCheckout(currentOrgId, planId)
      if (result.url) {
        window.location.href = result.url
      } else {
        setError(t('paymentUrlMissing'))
        setCreatingCheckout(null)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('createPaymentError'))
      setCreatingCheckout(null)
    }
  }

  const handleOpenPortal = async () => {
    if (!currentOrgId) return
    setOpeningPortal(true)
    setError('')
    try {
      const result = await apiClient.createBillingPortalSession(currentOrgId)
      if (result.url) {
        window.location.href = result.url
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('loadError'))
    } finally {
      setOpeningPortal(false)
    }
  }

  const handleCancelSubscription = async () => {
    if (!currentOrgId) return
    const confirmed = await confirm(t('cancelConfirmMessage'), {
      title: t('cancelConfirmTitle'),
      confirmLabel: t('cancelConfirmButton'),
      cancelLabel: t('cancelConfirmDismiss'),
    })
    if (!confirmed) return

    setCancellingSubscription(true)
    setError('')
    try {
      await apiClient.cancelSubscription(currentOrgId)
      setBillingStatus((prev) =>
        prev ? { ...prev, billing: { ...prev.billing, cancelAtPeriodEnd: true } } : prev
      )
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('loadError'))
    } finally {
      setCancellingSubscription(false)
    }
  }

  const handleResumeSubscription = async () => {
    if (!currentOrgId) return
    setResumingSubscription(true)
    setError('')
    try {
      await apiClient.resumeSubscription(currentOrgId)
      setBillingStatus((prev) =>
        prev ? { ...prev, billing: { ...prev.billing, cancelAtPeriodEnd: false } } : prev
      )
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('loadError'))
    } finally {
      setResumingSubscription(false)
    }
  }

  const handleStartTrial = async () => {
    if (!currentOrgId) return
    setStartingTrial(true)
    setError('')
    try {
      const result = await apiClient.startTrial(currentOrgId)
      if (result.ok) {
        setTrialStarted(true)
        // Refresh billing status
        const statusRes = await apiClient.getBillingStatus(currentOrgId)
        if (statusRes?.ok !== false) {
          setBillingStatus((prev) => ({
            active: statusRes?.active ?? prev?.active ?? true,
            planId: statusRes?.planId ?? statusRes?.billing?.plan ?? prev?.planId ?? 'growth',
            source: statusRes?.source ?? prev?.source ?? 'free_trial',
            badge: statusRes?.badge ?? prev?.badge ?? null,
            expiresAt:
              statusRes?.expiresAt ??
              statusRes?.billing?.currentPeriodEnd ??
              prev?.expiresAt ??
              null,
            usage: statusRes?.usage ?? prev?.usage ?? null,
            features: statusRes?.features ?? prev?.features ?? null,
            trial: statusRes?.trial ?? prev?.trial ?? null,
            stripeStatus: statusRes?.stripeStatus ?? prev?.stripeStatus ?? null,
            stripeCustomerId: statusRes?.stripeCustomerId ?? prev?.stripeCustomerId,
            currentPeriodEnd:
              statusRes?.currentPeriodEnd ??
              statusRes?.billing?.currentPeriodEnd ??
              prev?.currentPeriodEnd ??
              null,
            billingMode: statusRes?.billingMode ?? prev?.billingMode,
            billing: statusRes?.billing ?? prev?.billing,
            billingStatus: 'trialing',
            trialEndsAt:
              statusRes?.trialEndsAt ??
              statusRes?.billing?.trialEndsAt ??
              result.trialEndsAt ??
              prev?.trialEndsAt ??
              null,
          }))
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('trialStartError'))
    } finally {
      setStartingTrial(false)
    }
  }

  const billingMode: BillingMode = billingStatus?.billingMode ?? 'manual'
  const isManualMode = billingMode === 'manual'
  const isStripeMode = billingMode === 'stripe_test' || billingMode === 'stripe_live'

  const planLabel = (planId: string | null) => {
    if (planId === 'starter') return t('starterPlan')
    if (planId === 'growth' || planId === 'professional') return t('growthPlan')
    if (planId === 'enterprise') return t('enterprisePlan')
    return planId || ''
  }

  const statusLabel = () => {
    if (billingStatusLoading || (currentOrgId && billingStatusOrgId !== currentOrgId)) {
      return t('loadingStatus')
    }

    if (billingStatus?.source === 'early_access') {
      const until = parseDateLike(billingStatus.expiresAt)
      return until
        ? t('earlyAccessUntil', { date: until.toLocaleDateString(numberLocale) })
        : t('earlyAccessStatus')
    }

    if (billingStatus?.source === 'free_trial') {
      const exp = parseDateLike(billingStatus.expiresAt)
      if (!billingStatus.active) return t('trialExpired')
      if (exp)
        return `${t('freeTrial')} - ${t('trialActive')} (${t('trialExpires')} ${exp.toLocaleDateString(numberLocale)})`
      return `${t('freeTrial')} - ${t('trialActive')}`
    }

    if (billingStatus?.billingStatus === 'trialing') {
      const date = formatDate(billingStatus.trialEndsAt ?? billingStatus.billing?.trialEndsAt)
      if (!billingStatus.active) return t('trialExpired')
      const label = `${t('freeTrial')} - ${t('trialActive')}`
      return date ? `${label} (${t('trialExpires')} ${date})` : label
    }

    if (!billingStatus?.active || !billingStatus.planId) return t('noPlan')
    const exp = parseDateLike(billingStatus.expiresAt)
    if (exp && exp.getTime() < Date.now())
      return `${planLabel(billingStatus.planId)} — ${t('planExpired')}`
    if (exp)
      return `${planLabel(billingStatus.planId)} — ${t('planActive')} (${t('planExpires')} ${exp.toLocaleDateString(numberLocale)})`
    return `${planLabel(billingStatus.planId)} — ${t('planActive')}`
  }

  const stripeStatusBadge = () => {
    if (!effectiveStripeStatus) return null
    const cfg: Record<string, { cls: string; label: string }> = {
      trialing: { cls: 'bg-blue-100 text-blue-700 border-blue-200', label: t('statusTrialing') },
      early_access: {
        cls: 'bg-green-100 text-green-700 border-green-200',
        label: t('earlyAccessStatus'),
      },
      active: { cls: 'bg-green-100 text-green-700 border-green-200', label: t('statusActive') },
      manual_active: {
        cls: 'bg-teal-100 text-teal-700 border-teal-200',
        label: t('statusActive'),
      },
      past_due: { cls: 'bg-red-100 text-red-700 border-red-200', label: t('statusPastDue') },
      expired: { cls: 'bg-gray-100 text-gray-500 border-gray-200', label: t('statusExpired') },
      canceled: { cls: 'bg-gray-100 text-gray-600 border-gray-200', label: t('statusCanceled') },
      cancelled: { cls: 'bg-gray-100 text-gray-600 border-gray-200', label: t('statusCanceled') },
    }
    const c = cfg[effectiveStripeStatus]
    if (!c) return null
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${c.cls}`}
      >
        <CreditCard className="w-3 h-3" />
        {c.label}
      </span>
    )
  }

  const hasStripeCustomer = Boolean(billingStatus?.stripeCustomerId)
  const trialEndDate = formatDate(billingStatus?.trialEndsAt)
  const cancelAtPeriodEndDate = formatDate(
    billingStatus?.currentPeriodEnd ??
      billingStatus?.billing?.currentPeriodEnd ??
      billingStatus?.trialEndsAt
  )
  const manualStatus = billingStatus?.billingStatus
  const manualPlanEndDate =
    billingStatus?.currentPeriodEnd ?? billingStatus?.billing?.currentPeriodEnd
  const hasManualActiveBilling = manualStatus === 'manual_active' || manualStatus === 'active'
  const manualTrialUnavailable =
    manualStatus === 'expired' || manualStatus === 'canceled' || manualStatus === 'cancelled'
  const canStartManualTrial =
    isManualMode &&
    !billingStatusLoading &&
    !billingStatus?.active &&
    !trialStarted &&
    !manualTrialUnavailable
  const shouldShowManualContact =
    isManualMode &&
    !billingStatusLoading &&
    !billingStatus?.active &&
    !trialStarted &&
    manualTrialUnavailable

  return {
    router,
    searchParams,
    t,
    tPricing,
    locale,
    profile,
    currentOrgId,
    isAdmin,
    isLoading,
    billingStatus,
    setBillingStatus,
    billingStatusLoading,
    setBillingStatusLoading,
    billingStatusOrgId,
    setBillingStatusOrgId,
    creatingCheckout,
    setCreatingCheckout,
    startingTrial,
    setStartingTrial,
    trialStarted,
    setTrialStarted,
    openingPortal,
    setOpeningPortal,
    cancellingSubscription,
    setCancellingSubscription,
    resumingSubscription,
    setResumingSubscription,
    error,
    setError,
    confirm,
    currentOrg,
    numberLocale,
    formatDate,
    stripeReturn,
    effectiveStripeStatus,
    handleStripeCheckout,
    handleOpenPortal,
    handleCancelSubscription,
    handleResumeSubscription,
    handleStartTrial,
    billingMode,
    isManualMode,
    isStripeMode,
    planLabel,
    statusLabel,
    stripeStatusBadge,
    hasStripeCustomer,
    trialEndDate,
    cancelAtPeriodEndDate,
    manualStatus,
    manualPlanEndDate,
    hasManualActiveBilling,
    manualTrialUnavailable,
    canStartManualTrial,
    shouldShowManualContact,
  }
}

export type BillingCtx = ReturnType<typeof useBillingPage>
