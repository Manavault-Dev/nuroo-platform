'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient } from '@/lib/b2b/api'
import { useTranslations } from 'next-intl'
import {
  ArrowLeft,
  Loader2,
  Users,
  Calendar,
  Video,
  MapPin,
  Check,
  X,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
  Ticket,
} from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { StatCard } from '@/components/ui/soft'
import {
  COHORT_STATUS,
  Cohort,
  CohortStatus,
  Participant,
  Session,
} from '@/components/b2b/cohort/cohortModel'
import { SessionsTab } from '@/components/b2b/cohort/SessionsTab'
import { ParticipantsTab } from '@/components/b2b/cohort/ParticipantsTab'

// ─── Main Page ────────────────────────────────────────────────────────────────

type Tab = 'sessions' | 'participants'

export default function CohortDetailPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const cohortId = params.courseId as string
  const orgId = searchParams.get('orgId') ?? ''
  const t = useTranslations('b2b.pages.courses.detail')

  const { isAdmin, isSpecialist, profile, isLoading: authLoading } = usePageAuth()
  const [cohort, setCohort] = useState<Cohort | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [participants, setParticipants] = useState<Participant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('sessions')
  const [statusChanging, setStatusChanging] = useState(false)

  const load = useCallback(async () => {
    if (!orgId || !cohortId) return
    setLoading(true)
    try {
      const [cohortRes, sessionsRes, participantsRes] = await Promise.all([
        apiClient.getCohort(orgId, cohortId),
        apiClient.getCohortSessions(orgId, cohortId),
        apiClient.getCohortParticipants(orgId, cohortId),
      ])
      setCohort(cohortRes.cohort)
      setSessions(sessionsRes.sessions)
      setParticipants(participantsRes.participants)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [orgId, cohortId])

  useEffect(() => {
    if (!authLoading) load()
  }, [authLoading, load])

  const setStatus = async (status: CohortStatus) => {
    if (!cohort) return
    setStatusChanging(true)
    try {
      const res = await apiClient.updateCohort(orgId, cohortId, { status })
      setCohort(res.cohort)
    } catch {
      alert(t('errors.updateStatus'))
    } finally {
      setStatusChanging(false)
    }
  }

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
      </div>
    )
  }

  if (error || !cohort) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm">{error ?? t('errors.cohortNotFound')}</p>
        </div>
      </div>
    )
  }

  const st = COHORT_STATUS[cohort.status]
  const upcomingSessions = sessions.filter((s) => s.status === 'scheduled').length
  const completedSessions = sessions.filter((s) => s.status === 'completed').length
  // canManage: admin OR specialist who is the instructor of this cohort
  const canManage = isAdmin || (isSpecialist && cohort.instructorId === profile?.uid)

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Back */}
      <Link
        href={`/b2b/courses${orgId ? `?orgId=${orgId}` : ''}`}
        className="inline-flex items-center gap-2 rounded-xl px-3 py-2 -ml-3 text-sm font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-700 mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t('navigation.allGroups')}
      </Link>

      {/* Cohort Header */}
      <div className="bg-white border border-gray-100 rounded-3xl p-5 sm:p-6 mb-5 shadow-sm">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${st.bg}`}>
                {t(st.labelKey)}
              </span>
              {cohort.format === 'online' ? (
                <span className="flex items-center gap-1 text-xs text-blue-600">
                  <Video className="w-3.5 h-3.5" /> {t('format.online')}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-gray-500">
                  <MapPin className="w-3.5 h-3.5" /> {t('format.offline')}
                </span>
              )}
              {cohort.category && (
                <span className="text-xs text-gray-400 border border-gray-200 px-2 py-0.5 rounded-full">
                  {cohort.category}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-gray-900">{cohort.title}</h1>
            {cohort.instructorName && (
              <p className="text-sm text-gray-500 mt-0.5">{cohort.instructorName}</p>
            )}
            {cohort.description && (
              <p className="text-sm text-gray-600 mt-2 leading-relaxed">{cohort.description}</p>
            )}
          </div>

          {canManage && !['cancelled', 'completed'].includes(cohort.status) && (
            <div className="flex gap-2 flex-wrap shrink-0">
              {cohort.status === 'draft' && (
                <button
                  onClick={() => setStatus('open')}
                  disabled={statusChanging}
                  className="flex min-h-[44px] items-center gap-2 text-sm px-4 py-2.5 bg-emerald-500 text-white rounded-2xl font-semibold shadow-md shadow-emerald-500/20 hover:bg-emerald-600 disabled:opacity-50 transition-colors"
                >
                  {statusChanging ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  {t('actions.openEnrollment')}
                </button>
              )}
              {cohort.status === 'open' && (
                <button
                  onClick={() => setStatus('draft')}
                  disabled={statusChanging}
                  className="flex min-h-[44px] items-center gap-2 text-sm px-4 py-2.5 border border-gray-200 text-gray-600 rounded-2xl font-semibold hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  {t('actions.pause')}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-gray-100 pt-5 sm:grid-cols-4">
          <StatCard
            icon={Users}
            tone="sky"
            label={t('stats.participants')}
            value={cohort.enrolledCount}
          />
          <StatCard
            icon={Ticket}
            tone="violet"
            label={t('stats.totalSeats')}
            value={cohort.maxParticipants}
          />
          <StatCard
            icon={CheckCircle2}
            tone="emerald"
            label={t('stats.completed')}
            value={completedSessions}
          />
          <StatCard
            icon={Calendar}
            tone="amber"
            label={t('stats.upcoming')}
            value={upcomingSessions}
          />
        </div>

        <div className="mt-4 flex items-center gap-x-4 gap-y-2 text-sm text-gray-500 flex-wrap">
          <span className="flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            {cohort.startDate} — {cohort.endDate}
          </span>
          {cohort.price > 0 && (
            <span className="rounded-full bg-primary-50 px-3 py-1 font-bold text-primary-700">
              {cohort.price.toLocaleString()} {cohort.currency}
            </span>
          )}
          {cohort.ageMin != null && (
            <span>{t('stats.ageRange', { min: cohort.ageMin, max: cohort.ageMax ?? '∞' })}</span>
          )}
        </div>

        {/* Google Meet / online link */}
        {cohort.format === 'online' && cohort.meetingUrl && (
          <a
            href={cohort.meetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 text-sm text-primary-600 font-medium hover:underline"
          >
            <Video className="w-4 h-4" />
            {t('sessions.openGoogleMeet')}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
        {cohort.format === 'online' && !cohort.meetingUrl && canManage && (
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <span className="text-xs text-amber-600 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {t('sessions.meetMissing')}
            </span>
            <Link
              href="/b2b/settings/calendar"
              className="text-xs text-primary-600 font-medium underline underline-offset-2 hover:text-primary-700"
            >
              {t('sessions.connectGoogleCalendar')}
            </Link>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-5 flex w-full gap-1.5 rounded-2xl bg-gray-100/80 p-1.5 sm:w-fit">
        {(
          [
            {
              key: 'sessions',
              label: t('tabs.sessions'),
              icon: Calendar,
              count: sessions.filter((s) => s.status !== 'cancelled').length,
            },
            {
              key: 'participants',
              label: t('tabs.participants'),
              icon: Users,
              count: participants.filter((p) => p.status === 'active').length,
            },
          ] as const
        ).map(({ key, label, icon: Icon, count }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all sm:flex-none ${
              tab === key
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
            <span className="bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded-full">
              {count}
            </span>
          </button>
        ))}
      </div>

      {tab === 'sessions' ? (
        <SessionsTab
          sessions={sessions}
          participants={participants}
          orgId={orgId}
          cohortId={cohortId}
          isAdmin={canManage}
          cohortFormat={cohort.format}
          onSessionsChange={setSessions}
          t={t}
        />
      ) : (
        <ParticipantsTab
          participants={participants}
          orgId={orgId}
          cohortId={cohortId}
          isAdmin={canManage}
          cohort={cohort}
          onParticipantsChange={setParticipants}
          t={t}
        />
      )}
    </div>
  )
}
