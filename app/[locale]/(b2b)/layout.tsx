'use client'

import { useCallback, useEffect, Suspense, useState, useRef } from 'react'
import { useRouter, usePathname } from '@/i18n/navigation'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { AuthProvider, useAuth } from '@/lib/b2b/AuthContext'
import { resolvePostLoginPath } from '@/src/config/routes'
import { BrandingProvider } from '@/lib/b2b/brandingContext'
import { AlertProvider } from '@/components/ui/AlertDialog'
import { Sidebar } from '@/components/b2b/Sidebar'
import { Header } from '@/components/b2b/Header'
import { SubscriptionBanner } from '@/components/ui/SubscriptionBanner'
import { SubscriptionPaywall } from '@/components/ui/SubscriptionPaywall'
import { getSubscriptionState } from '@/lib/b2b/subscriptionState'
import { usePlatformAdmin } from '@/lib/b2b/usePlatformAdmin'
import { usePlatformAdminView } from '@/lib/b2b/platformAdminView'
import { useSidebarPinned } from '@/lib/b2b/useSidebarPinned'
import { apiClient, type BillingStatusResponse } from '@/lib/b2b/api'
import { PlanProvider } from '@/lib/b2b/planContext'
import { initClientSentry, runWhenIdle, shouldLoadClientSentry } from '@/lib/sentryClient'

const NO_CHROME_PAGES = [
  '/b2b/login',
  '/b2b/register',
  '/b2b/onboarding',
  '/b2b/join',
  '/b2b/forgot-password',
]

/**
 * Pages that must remain accessible even when the subscription is expired/suspended.
 * Check is a prefix match so /b2b/billing/success etc. are also allowed.
 */
const PAYWALL_BYPASS_PATHS = [
  '/b2b/billing',
  '/b2b/settings',
  '/b2b/organization',
  '/b2b/login',
  '/b2b/register',
  '/b2b/onboarding',
  '/b2b/join',
  '/b2b/forgot-password',
]

function LoadingSpinner() {
  const t = useTranslations('b2b.common')
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500 mx-auto"></div>
        <p className="mt-4 text-gray-600">{t('loading')}</p>
      </div>
    </div>
  )
}

function B2BLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const tBilling = useTranslations('b2b.pages.billing')
  const { user, profile, isLoading, currentOrgId: authOrgId } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [overlayVisible, setOverlayVisible] = useState(false)
  const [sidebarPinned, toggleSidebarPinned] = useSidebarPinned()

  // ── Subscription state ───────────────────────────────────────────────────
  const [billingData, setBillingData] = useState<BillingStatusResponse | null>(null)
  const billingFetchedForOrg = useRef<string | null>(null)
  const pathForMatch = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, '') || pathname
  const isNoChromePage = NO_CHROME_PAGES.some(
    (p) => pathForMatch === p || pathForMatch.startsWith(p + '/')
  )

  const openSidebar = () => {
    setSidebarOpen(true)
    setIsClosing(false)
  }

  const closeSidebar = () => {
    if (!sidebarOpen) return
    setIsClosing(true)
    setTimeout(() => {
      setSidebarOpen(false)
      setIsClosing(false)
      setOverlayVisible(false)
    }, 300)
  }

  useEffect(() => {
    if (sidebarOpen && !isClosing) {
      const id = requestAnimationFrame(() => setOverlayVisible(true))
      return () => cancelAnimationFrame(id)
    }
  }, [sidebarOpen, isClosing])

  useEffect(() => {
    setSidebarOpen(false)
    setIsClosing(false)
    setOverlayVisible(false)
  }, [pathname])

  const requestedOrgId = searchParams.get('orgId')
  const requestedOrg = profile?.organizations.find((org) => org.orgId === requestedOrgId)
  const authOrg = profile?.organizations.find((org) => org.orgId === authOrgId)
  const currentOrgId = requestedOrg?.orgId || authOrg?.orgId || profile?.organizations?.[0]?.orgId
  const currentOrgRole =
    requestedOrg?.role || authOrg?.role || profile?.organizations?.[0]?.role || null
  const canManageBilling = currentOrgRole === 'admin'
  const refreshBillingStatus = useCallback(async (orgId: string) => {
    try {
      const nextBillingData = await apiClient.getBillingStatus(orgId)
      setBillingData(nextBillingData)
    } catch {
      // Network failure — treat as no data, do not block access
    }
  }, [])

  // The layout stays mounted while the user logs out and another account logs
  // in (client-side navigation, no reload). Drop the previous account's plan/
  // billing right away so it is never shown to — or reused for — the new one.
  const activeUid = user?.uid ?? null
  const lastBillingUid = useRef<string | null>(activeUid)
  useEffect(() => {
    if (lastBillingUid.current === activeUid) return
    lastBillingUid.current = activeUid
    setBillingData(null)
    billingFetchedForOrg.current = null
    // Pictures fetched for the previous person must not linger for the next.
    apiClient.clearBlobCache()
  }, [activeUid])

  // Fetch billing status once per org (not on every navigation)
  useEffect(() => {
    if (!currentOrgId || !user || isLoading) return
    if (billingFetchedForOrg.current === currentOrgId) return
    billingFetchedForOrg.current = currentOrgId
    void refreshBillingStatus(currentOrgId)
  }, [currentOrgId, user, isLoading, refreshBillingStatus])

  useEffect(() => {
    if (!currentOrgId || !user || isLoading) return

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshBillingStatus(currentOrgId)
      }
    }

    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)

    return () => {
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [currentOrgId, user, isLoading, refreshBillingStatus])

  // Derive plan id: trial users get enterprise-level access (no restrictions)
  const isPlatformAdmin = usePlatformAdmin(user?.uid)
  const { view: adminView } = usePlatformAdminView()

  // A platform admin's home is the platform tools, not an organization's dashboard.
  useEffect(() => {
    if (
      isPlatformAdmin &&
      adminView === 'platform' &&
      (pathForMatch === '/b2b' || pathForMatch === '/b2b/')
    ) {
      router.replace('/b2b/admin/metrics')
    }
  }, [isPlatformAdmin, adminView, pathForMatch, router])
  const isEarlyAccess = billingData?.source === 'early_access'
  const isTrial =
    isEarlyAccess ||
    billingData?.source === 'free_trial' ||
    billingData?.billingStatus === 'trialing' ||
    billingData?.trial?.active === true
  const rawPlanId = isTrial ? 'enterprise' : (billingData?.planId ?? billingData?.plan ?? null)
  const planIsLoading =
    !currentOrgId || (!billingData && billingFetchedForOrg.current !== currentOrgId)

  // Derive subscription state from billing API response
  // Early access is free pilot access: the organization's own (possibly
  // expired) trial/subscription fields must not decide anything while it lasts.
  const subscriptionState = getSubscriptionState(
    (isEarlyAccess
      ? 'early_access'
      : (billingData?.billing?.status ?? billingData?.billingStatus ?? null)) as Parameters<
      typeof getSubscriptionState
    >[0],
    isEarlyAccess
      ? (billingData?.expiresAt ?? null)
      : (billingData?.billing?.trialEndsAt ??
          billingData?.billing?.currentPeriodEnd ??
          billingData?.expiresAt ??
          null),
    billingData?.active ?? true // optimistic: allow while loading
  )

  const pathForPaywall = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, '') || pathname
  const isPaywallBypassed = PAYWALL_BYPASS_PATHS.some(
    (p) => pathForPaywall === p || pathForPaywall.startsWith(p + '/')
  )
  // Shown on every page (not just /b2b/billing) so admins on a trial that's
  // about to expire see the countdown wherever they're working, instead of
  // only finding out if they happen to visit the billing page first.
  const showSubscriptionBanner =
    subscriptionState.bannerType !== 'none' && canManageBilling && !isPlatformAdmin
  const localizedSubscriptionMessage = (() => {
    const days = subscriptionState.daysRemaining ?? 0

    if (subscriptionState.status === 'suspended') return tBilling('bannerSuspended')
    if (subscriptionState.status === 'past_due') return tBilling('bannerPastDue')
    if (subscriptionState.status === 'early_access_ending') {
      return tBilling('bannerEarlyAccessEnding', { days })
    }
    if (subscriptionState.status === 'trial_expiring') {
      return tBilling('bannerTrialExpiring', { days })
    }
    if (subscriptionState.status === 'trial') {
      return subscriptionState.daysRemaining === null
        ? tBilling('bannerTrialActive')
        : tBilling('bannerTrialActiveWithDays', { days })
    }
    if (subscriptionState.status === 'expired') {
      return subscriptionState.isTrial
        ? tBilling('bannerTrialExpired')
        : tBilling('bannerSubscriptionExpired')
    }
    if (subscriptionState.status === 'unknown') return tBilling('bannerNoActiveSubscription')

    return subscriptionState.message
  })()
  const localizedSubscriptionCta =
    subscriptionState.ctaLabel === 'Contact Support'
      ? tBilling('ctaContactSupport')
      : subscriptionState.ctaLabel === 'Update Billing'
        ? tBilling('ctaUpdateBilling')
        : subscriptionState.ctaLabel === 'Manage Billing'
          ? tBilling('ctaManageBilling')
          : tBilling('ctaChoosePlan')
  // Platform admins run Nuroo — they are never its customers, so the paywall
  // never applies to them (their organization's data and rights are untouched).
  const showPaywall =
    subscriptionState.blockType !== 'none' &&
    !isPaywallBypassed &&
    !isNoChromePage &&
    !!user &&
    !isPlatformAdmin

  useEffect(() => {
    if (isLoading) return
    if (!user && !isNoChromePage) {
      const qs = searchParams.toString()
      const returnPath = qs ? `${pathname}?${qs}` : pathname
      router.push(`/b2b/login?redirect=${encodeURIComponent(returnPath)}`)
      return
    }
    // Past its first step, onboarding already has an organization and must not be left early.
    const isSettingUp = pathForMatch === '/b2b/onboarding' && searchParams.has('step')
    if (user && isNoChromePage && !isSettingUp) {
      const destination = resolvePostLoginPath(profile, searchParams.get('redirect'))
      const destPath = destination.split('?')[0]
      if (pathForMatch !== destPath) {
        router.replace(destination)
      }
    }
  }, [user, profile, isLoading, pathname, pathForMatch, isNoChromePage, searchParams, router])

  useEffect(() => {
    if (!user || !profile?.organizations?.length || !requestedOrgId) return
    if (profile.organizations.some((org) => org.orgId === requestedOrgId)) return

    const params = new URLSearchParams(searchParams.toString())
    params.set('orgId', currentOrgId ?? profile.organizations[0].orgId)
    const query = params.toString()
    router.replace(query ? `${pathForMatch}?${query}` : pathForMatch)
  }, [currentOrgId, pathForMatch, profile, requestedOrgId, router, searchParams, user])

  // Привязываем каждую ошибку к конкретному пользователю
  useEffect(() => {
    if (!shouldLoadClientSentry()) return

    let cancelled = false

    const cancelIdle = runWhenIdle(() => {
      void initClientSentry()?.then((Sentry) => {
        if (cancelled) return
        if (!Sentry) return

        if (user && profile) {
          Sentry.setUser({
            id: user.uid,
            email: user.email ?? undefined,
            username: profile.name,
          })
          Sentry.setTag('orgId', currentOrgId ?? 'unknown')
          Sentry.setTag('role', currentOrgRole ?? 'unknown')
        } else if (!user) {
          Sentry.setUser(null)
        }
      })
    })

    return () => {
      cancelled = true
      cancelIdle()
    }
  }, [user, profile, currentOrgId, currentOrgRole])

  if (isLoading) {
    return <LoadingSpinner />
  }
  if (isNoChromePage) {
    return <>{children}</>
  }
  if (!user) {
    return null
  }

  return (
    <PlanProvider rawPlanId={rawPlanId} isLoading={planIsLoading} earlyAccess={isEarlyAccess}>
      <BrandingProvider orgId={currentOrgId}>
        <AlertProvider>
          <div className="b2b-app-bg clip-x min-h-screen bg-gray-50 flex">
            <Sidebar
              profile={profile}
              currentOrgId={currentOrgId}
              isMobileOpen={sidebarOpen}
              isClosing={isClosing}
              onMobileClose={closeSidebar}
              pinned={sidebarPinned}
              onTogglePinned={toggleSidebarPinned}
            />
            {/* md:z-40 lifts the content (and every modal inside it) above the fixed
                sidebar (z-30). Without it the whole content stacking context sat
                under the sidebar, so dialogs were clipped by it. */}
            <div
              className={`flex-1 flex flex-col min-w-0 relative isolate pt-14 md:pt-0 md:z-40 md:transition-[margin] md:duration-200 md:ease-out ${sidebarPinned ? 'md:ml-[17rem]' : 'md:ml-[4.5rem]'}`}
            >
              <Header
                profile={profile}
                isSidebarOpen={sidebarOpen}
                isOrgAdmin={canManageBilling}
                onMenuClick={sidebarOpen ? closeSidebar : openSidebar}
              />
              {showSubscriptionBanner && (
                <SubscriptionBanner
                  bannerType={subscriptionState.bannerType}
                  message={localizedSubscriptionMessage}
                  ctaLabel={localizedSubscriptionCta}
                  orgId={currentOrgId}
                  daysRemaining={subscriptionState.daysRemaining}
                />
              )}
              {/* No z-index on <main>: it would make every dialog inside a page (z-50 and up) rank
                  below the top bar (z-45), and the top of the dialog would hide under it.
                  clip-x, not overflow-auto: the window scrolls the page, and a scroll container
                  here that never scrolls would stop every `sticky` inside a page. */}
              <main className="flex-1 clip-x relative min-h-0" style={{ touchAction: 'pan-y' }}>
                {children}
              </main>
            </div>
            {showPaywall && (
              <SubscriptionPaywall
                blockType={subscriptionState.blockType as 'expired' | 'suspended'}
                message={localizedSubscriptionMessage}
                ctaLabel={localizedSubscriptionCta}
                orgId={currentOrgId}
              />
            )}
            {sidebarOpen && (
              <div
                role="presentation"
                aria-hidden
                className={[
                  'fixed inset-0 z-40 md:hidden bg-black/50 transition-opacity duration-300 ease-out',
                  isClosing
                    ? 'opacity-0 pointer-events-none'
                    : overlayVisible
                      ? 'opacity-100'
                      : 'opacity-0',
                ].join(' ')}
                onClick={closeSidebar}
              />
            )}
          </div>
        </AlertProvider>
      </BrandingProvider>
    </PlanProvider>
  )
}

export default function B2BLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <Suspense fallback={<LoadingSpinner />}>
        <B2BLayoutContent>{children}</B2BLayoutContent>
      </Suspense>
    </AuthProvider>
  )
}
