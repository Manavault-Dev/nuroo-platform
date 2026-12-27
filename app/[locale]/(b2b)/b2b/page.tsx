'use client'

import { useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { apiClient, type ChildSummary } from '@/lib/b2b/api'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { useBranding } from '@/lib/b2b/brandingContext'
import type { OrgPost } from '@/lib/b2b/orgPosts'
import {
  attentionItems,
  countChildren,
  gettingStarted,
  heroState,
  localDay,
  quickActions,
  statTiles,
  todaysBookings,
} from '@/lib/b2b/dashboardRules'
import { Hero } from '@/components/b2b/dashboard/Hero'
import { TodayCard, type TodayRow } from '@/components/b2b/dashboard/TodayCard'
import { AttentionList } from '@/components/b2b/dashboard/AttentionList'
import { FamilySnapshot } from '@/components/b2b/dashboard/FamilySnapshot'
import { GettingStarted } from '@/components/b2b/dashboard/GettingStarted'
import { BookingSetupCard } from '@/components/b2b/bookings/BookingSetupCard'
import { usePlanGate } from '@/lib/b2b/planGate'
import { QuickActions } from '@/components/b2b/dashboard/QuickActions'
import { RecentPosts } from '@/components/b2b/dashboard/RecentPosts'
import { StatsStrip } from '@/components/b2b/dashboard/StatsStrip'
import { StudentRoster } from '@/components/b2b/dashboard/StudentRoster'

function DashboardSkeleton() {
  return (
    <div className="space-y-5 p-5 lg:p-8" aria-busy="true">
      <div className="h-8 w-64 animate-pulse rounded-xl bg-gray-100" />
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-11 w-40 animate-pulse rounded-xl bg-gray-100" />
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-2xl bg-gray-100" />
      <div className="h-24 animate-pulse rounded-2xl bg-gray-100" />
    </div>
  )
}

/**
 * The first screen after signing in. It answers "what do I do now?": one click to the
 * things people come to do, a short list for a new organization, what needs a decision,
 * and a few numbers. Nothing here is decoration.
 */
export default function DashboardPage() {
  const locale = useLocale()
  const t = useTranslations('b2b.pages.dashboard')
  const { profile, orgId, isAdmin, isLoading: authLoading } = usePageAuth()
  const { isBusiness } = usePlanGate()
  const { branding } = useBranding()

  const [children, setChildren] = useState<ChildSummary[]>([])
  const [teamCount, setTeamCount] = useState(0)
  const [completionPct, setCompletionPct] = useState<number | null>(null)
  const [posts, setPosts] = useState<OrgPost[]>([])
  const [joinRequests, setJoinRequests] = useState(0)
  const [bookings, setBookings] = useState<
    Awaited<ReturnType<typeof apiClient.getOrgBookings>>['bookings'] | null
  >(null)
  const [dataLoading, setDataLoading] = useState(true)

  useEffect(() => {
    if (authLoading || !orgId || !profile) return
    let cancelled = false
    const adminRole = profile.organizations.find((o) => o.orgId === orgId)?.role === 'admin'
    const load = async () => {
      try {
        // Each part may fail on its own: the page still shows what it has.
        const [childrenData, team, reports, postsPage, requests, bookingsRes] = await Promise.all([
          apiClient.getChildren(orgId),
          adminRole ? apiClient.getTeam(orgId).catch(() => []) : Promise.resolve([]),
          apiClient.getReports(orgId, 7).catch(() => null),
          apiClient.listOrgPosts(orgId, { limit: 20 }).catch(() => null),
          apiClient.getJoinRequests(orgId).catch(() => null),
          // only an administrator may read every booking: for others this stays empty and the card hides
          adminRole ? apiClient.getOrgBookings(orgId).catch(() => null) : Promise.resolve(null),
        ])
        if (cancelled) return
        setChildren(childrenData)
        setTeamCount(Array.isArray(team) ? team.length : 0)
        const completion = reports?.childCompletion ?? []
        setCompletionPct(
          completion.length
            ? Math.round(completion.reduce((sum, c) => sum + c.percent, 0) / completion.length)
            : null
        )
        // "Recent" means by date: the feed puts pinned posts first, the dashboard does not.
        setPosts(
          [...(postsPage?.items ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        )
        setJoinRequests(requests?.requests.length ?? 0)
        setBookings(bookingsRes?.bookings ?? null)
      } catch {
        // the layout handles authorization errors
      } finally {
        if (!cancelled) setDataLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [orgId, profile, authLoading])

  const role = isAdmin ? 'admin' : 'specialist'
  const counts = useMemo(() => countChildren(children), [children])
  const unreadReplies = useMemo(
    () => posts.reduce((sum, post) => sum + (post.replies?.unread ?? 0), 0),
    [posts]
  )

  if (authLoading || dataLoading) return <DashboardSkeleton />

  const currentOrg =
    profile?.organizations.find((o) => o.orgId === orgId) || profile?.organizations[0]
  const firstName = profile?.name?.split(' ')[0] || t('there')
  const orgName = branding?.name || currentOrg?.orgName || t('yourCenter')
  const hour = new Date().getHours()
  const greeting = hour < 12 ? t('goodMorning') : hour < 18 ? t('goodAfternoon') : t('goodEvening')
  const todayLabel = new Date().toLocaleDateString(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })

  const start = gettingStarted({
    role,
    orgId,
    children: counts,
    postCount: posts.length,
    teamCount,
  })
  const attention = attentionItems({
    orgId,
    children: counts,
    joinRequests,
    unreadReplies,
    completionPct,
  })
  // While a new organization is still setting up and nothing needs anyone, "all clear"
  // is noise: the getting-started list says what to do.
  const showAttention = attention.length > 0 || start.complete
  const hero = heroState({ start, attention, children: counts })

  const today = localDay()
  const todayRows: TodayRow[] | null = bookings
    ? todaysBookings(bookings, today).map((b) => ({
        ...b,
        who: children.find((c) => c.id === b.childId)?.name ?? t('todayUnknownWho'),
      }))
    : null

  return (
    <div className="w-full space-y-5 p-5 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold leading-tight text-gray-900 sm:text-[28px]">
          {greeting}, {firstName} <span aria-hidden="true">👋</span>
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          {orgName} · {todayLabel}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Hero state={hero} postHref={`/b2b/news?orgId=${orgId}&new=1`} />
        </div>
        <div className="lg:col-span-5">
          <QuickActions actions={quickActions(role, orgId)} />
        </div>
      </div>

      <StatsStrip tiles={statTiles({ role, children: counts, teamCount })} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {!start.complete && <GettingStarted state={start} />}
          {isBusiness && orgId && (
            <BookingSetupCard orgId={orgId} role={role} uid={profile?.uid} variant="dashboard" />
          )}
          {showAttention && <AttentionList items={attention} />}
        </div>
        {todayRows ? (
          <TodayCard rows={todayRows} allHref={`/b2b/bookings?orgId=${orgId}`} />
        ) : (
          <RecentPosts
            posts={posts.slice(0, 4)}
            newPostHref={`/b2b/news?orgId=${orgId}&new=1`}
            allPostsHref={`/b2b/news?orgId=${orgId}`}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {todayRows && (
          <RecentPosts
            posts={posts.slice(0, 4)}
            newPostHref={`/b2b/news?orgId=${orgId}&new=1`}
            allPostsHref={`/b2b/news?orgId=${orgId}`}
          />
        )}
        {isAdmin ? <FamilySnapshot childList={children} orgId={orgId as string} /> : null}
      </div>

      {!isAdmin && <StudentRoster childList={children} orgId={orgId as string} />}
    </div>
  )
}
