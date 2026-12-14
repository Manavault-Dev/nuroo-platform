'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useParams, useSearchParams } from 'next/navigation'
import { Link } from '@/i18n/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useAuth } from '@/lib/b2b/AuthContext'
import { PageSpinner } from '@/components/ui/Spinner'
import { ApiError, apiClient, type ChildDetail, type TimelineResponse } from '@/lib/b2b/api'
import { useAlert } from '@/components/ui/AlertDialog'
import { formatDay } from '@/lib/b2b/expenseForm'
import { ActivityFeed } from '@/components/b2b/ActivityFeed'
import { avatarGradient, initials } from '@/components/b2b/child/childAvatar'
import { StatChip } from '@/components/b2b/child/ChildStatChip'
import { SummaryTab } from '@/components/b2b/child/SummaryTab'
import { HomeProgressCard } from '@/components/b2b/child/HomeProgressCard'
import { AssignmentsTab } from '@/components/b2b/child/AssignmentsTab'
import { GuardiansTab } from '@/components/b2b/child/GuardiansTab'
import { ParentAccessCard } from '@/components/b2b/child/ParentAccessCard'
import { IntakeTab } from '@/components/b2b/child/IntakeTab'
import { FinanceTab } from '@/components/b2b/child/FinanceTab'
import { AttendanceHistoryTab } from '@/components/b2b/child/AttendanceHistoryTab'
import { DevelopmentTab } from '@/components/b2b/child/DevelopmentTab'
import { useChildPlacement } from '@/components/b2b/child/useChildPlacement'
import { usePageAuth } from '@/lib/b2b/usePageAuth'

import {
  ArrowLeft,
  AlertCircle,
  User,
  FileText,
  Wallet,
  CalendarDays,
  Stethoscope,
  BookOpen,
  Users,
  LayoutDashboard,
  X,
  Sparkles,
  Loader2,
  Pencil,
  Check,
  Archive,
  Undo2,
} from 'lucide-react'

const AIReportBuilder = dynamic(() =>
  import('@/components/b2b/AIReportBuilder').then((m) => ({ default: m.AIReportBuilder }))
)

// ── Tabs ──────────────────────────────────────────────────────────────────────
// One place for each kind of record: the summary only points to them, it does not repeat them.

type Tab = 'summary' | 'development' | 'attendance' | 'finance' | 'homework' | 'family' | 'intake'

const TABS: { id: Tab; icon: React.ReactNode; adminOnly?: boolean }[] = [
  { id: 'summary', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'development', icon: <Stethoscope className="w-4 h-4" /> },
  { id: 'attendance', icon: <CalendarDays className="w-4 h-4" /> },
  { id: 'finance', icon: <Wallet className="w-4 h-4" />, adminOnly: true },
  { id: 'homework', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'family', icon: <Users className="w-4 h-4" /> },
  { id: 'intake', icon: <FileText className="w-4 h-4" /> },
]

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ChildDetailPage() {
  const router = useRouter()
  const params = useParams()
  const searchParams = useSearchParams()
  const { currentOrgId, profile } = useAuth()
  const childId = params.childId as string
  const orgId = searchParams.get('orgId') || currentOrgId || ''

  const [childDetail, setChildDetail] = useState<ChildDetail | null>(null)
  const [timeline, setTimeline] = useState<TimelineResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<Tab>('summary')
  const [showAIReport, setShowAIReport] = useState(false)
  const [aiReportSent, setAIReportSent] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const { alert, confirm } = useAlert()
  const ta = useTranslations('b2b.pages.children.archive')

  const t = useTranslations('b2b.pages.childDetail')
  const tp = useTranslations('b2b.pages.childProfile')
  const { isAdmin } = usePageAuth()
  const place = useChildPlacement(orgId, childId)
  const tAIReport = useTranslations('b2b.pages.aiReport')
  const locale = useLocale()
  const dateLocale = locale === 'ru' ? 'ru-RU' : locale === 'ky' ? 'ky-KG' : 'en-US'

  useEffect(() => {
    if (!orgId) {
      router.push('/b2b/children')
      return
    }
    const load = async () => {
      try {
        const [detail, tl] = await Promise.all([
          apiClient.getChildDetail(orgId, childId),
          apiClient.getTimeline(orgId, childId, 30),
        ])
        setChildDetail(detail)
        setTimeline(tl)
      } catch (err) {
        setError(err instanceof Error ? err.message : t('failedToLoad'))
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [orgId, childId, router, t])

  const handleStartEditName = () => {
    setNameInput(childDetail?.name || '')
    setEditingName(true)
  }

  const handleSaveName = async () => {
    const trimmed = nameInput.trim()
    if (!trimmed || !orgId || !childDetail) return
    setSavingName(true)
    try {
      await apiClient.updateChildName(orgId, childId, trimmed)
      setChildDetail({ ...childDetail, name: trimmed })
      setEditingName(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToLoad'))
    } finally {
      setSavingName(false)
    }
  }

  const formatShortDate = (d: string) => new Date(d).toLocaleDateString(dateLocale)

  // Back from the archive: on the roster again, with the parent and the groups it had.
  const handleRestore = async () => {
    if (!childDetail || !(await confirm(ta('restoreConfirm', { name: childDetail.name })))) return
    setRestoring(true)
    try {
      await apiClient.restoreChild(orgId, childId)
      setChildDetail(await apiClient.getChildDetail(orgId, childId))
      alert(ta('restored', { name: childDetail.name }), { type: 'success' })
    } catch (err) {
      const limit = err instanceof ApiError && err.code === 'PLAN_LIMIT'
      alert(limit ? ta('restoreLimit') : err instanceof Error ? err.message : ta('restoreFailed'), {
        type: 'error',
      })
    } finally {
      setRestoring(false)
    }
  }

  // ── Loading ──────────────────────────────────────────────────────────────────

  if (loading) return <PageSpinner />

  if (!childDetail)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-gray-900 mb-1">{t('notFoundTitle')}</h3>
          <p className="text-sm text-gray-500 mb-4">{error || t('notFoundDescription')}</p>
          <Link
            href={`/b2b/children?orgId=${orgId}`}
            className="text-primary-600 hover:text-primary-700 text-sm font-medium"
          >
            {t('backToChildren')}
          </Link>
        </div>
      </div>
    )

  const grad = avatarGradient(childDetail.name)
  const archive = childDetail.archive ?? null

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ── Hero header ────────────────────────────────────────────────────── */}
      <div className="bg-white border-b border-gray-100 shadow-sm">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-0">
          {/* Back */}
          <Link
            href={`/b2b/children?orgId=${orgId}`}
            className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('backToChildren')}
          </Link>

          {/* Child identity */}
          <div className="flex items-start gap-5 mb-5">
            <div
              className={`w-[72px] h-[72px] rounded-3xl bg-gradient-to-br ${grad} flex items-center justify-center flex-shrink-0 shadow-md ring-4 ring-white`}
            >
              <span className="text-white font-bold text-xl">{initials(childDetail.name)}</span>
            </div>
            <div className="flex-1 min-w-0 pt-1">
              <div className="flex items-start justify-between gap-3">
                {editingName ? (
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveName()
                        if (e.key === 'Escape') setEditingName(false)
                      }}
                      autoFocus
                      className="text-2xl font-bold text-gray-900 leading-tight border-b-2 border-primary-500 outline-none bg-transparent flex-1 min-w-0"
                    />
                    <button
                      onClick={handleSaveName}
                      disabled={savingName || !nameInput.trim()}
                      className="shrink-0 p-1.5 text-primary-600 hover:bg-primary-50 rounded-lg disabled:opacity-50 transition-colors"
                    >
                      {savingName ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      onClick={() => setEditingName(false)}
                      disabled={savingName}
                      className="shrink-0 p-1.5 text-gray-400 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900 leading-tight min-w-0">
                    <span className="truncate">{childDetail.name}</span>
                    {!archive && (
                      <button
                        onClick={handleStartEditName}
                        className="shrink-0 p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        title={t('editName')}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                  </h1>
                )}
                {!archive && (
                  <button
                    onClick={() => {
                      setShowAIReport(true)
                      setAIReportSent(false)
                    }}
                    className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-primary-600 bg-primary-50 border border-primary-200 rounded-xl hover:bg-primary-100 transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    {tAIReport('buttonLabel')}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                {childDetail.age && (
                  <StatChip
                    icon={<User className="w-3.5 h-3.5" />}
                    label={t('age')}
                    value={childDetail.age}
                    color="gray"
                  />
                )}
                {archive ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                    <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                    {ta('badge')}
                  </span>
                ) : childDetail.parentInfo ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 border border-green-100 px-2.5 py-1 rounded-full">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full inline-block" />
                    {t('parentConnected')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTab('family')}
                    className="flex items-center gap-1 text-xs font-medium text-gray-600 bg-gray-100 border border-gray-200 px-2.5 py-1 rounded-full transition-colors hover:bg-gray-200"
                  >
                    {t('noGuardianLinked')}
                    <span className="font-semibold text-primary-700">
                      · {tp(isAdmin ? 'access.invite' : 'access.open')}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* In the archive: the history is here to read; nothing new is added */}
          {archive && (
            <div
              role="status"
              className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3"
            >
              <Archive className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="min-w-0 flex-1 basis-56 text-sm">
                <p className="font-semibold text-amber-900">
                  {ta('bannerTitle', { reason: ta(`reasons.${archive.reason}`) })}
                  {archive.leftOn &&
                    ` · ${ta('leftOnShort', { date: formatDay(archive.leftOn, locale) })}`}
                </p>
                <p className="text-amber-800">{archive.note || ta('bannerHint')}</p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleRestore}
                  disabled={restoring}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-amber-900 ring-1 ring-amber-300 transition-colors hover:bg-amber-100 disabled:opacity-50"
                >
                  {restoring ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Undo2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  {ta('restore')}
                </button>
              )}
            </div>
          )}

          {/* Tab nav */}
          <div className="flex items-center gap-1 -mb-px overflow-x-auto">
            {TABS.filter((tab) => !tab.adminOnly || isAdmin).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`mb-2 flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-primary-600 text-white shadow-md shadow-primary-600/20'
                    : 'text-gray-500 hover:bg-gray-100 hover:text-gray-800'
                }`}
              >
                {tab.icon}
                {tp(`tabs.${tab.id}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Tab content ────────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'summary' && (
          <SummaryTab
            orgId={orgId}
            childId={childId}
            isAdmin={isAdmin}
            placement={place}
            onOpen={setActiveTab}
          />
        )}

        {activeTab === 'development' && (
          <DevelopmentTab
            orgId={orgId}
            childId={childId}
            isAdmin={isAdmin}
            currentUid={profile?.uid ?? ''}
            program={place.placement?.program ?? []}
          />
        )}

        {activeTab === 'attendance' && <AttendanceHistoryTab orgId={orgId} childId={childId} />}

        {activeTab === 'finance' && isAdmin && (
          <FinanceTab orgId={orgId} childId={childId} name={childDetail.name} />
        )}

        {activeTab === 'homework' && (
          <div className="space-y-6">
            <HomeProgressCard childDetail={childDetail} timeline={timeline} />
            <AssignmentsTab
              orgId={orgId}
              childId={childId}
              t={t}
              formatShortDate={formatShortDate}
            />
          </div>
        )}

        {activeTab === 'family' && !archive && !childDetail.parentInfo && (
          <div className="mb-6">
            <ParentAccessCard
              orgId={orgId}
              childId={childId}
              childName={childDetail.name}
              isAdmin={isAdmin}
              onChanged={async () => setChildDetail(await apiClient.getChildDetail(orgId, childId))}
            />
          </div>
        )}

        {activeTab === 'family' && (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
            <section className="space-y-3 xl:col-span-2">
              <div>
                <h2 className="text-base font-bold text-gray-900">{tp('family.feedTitle')}</h2>
                <p className="mt-0.5 text-sm text-gray-500">{tp('family.feedHint')}</p>
              </div>
              <ActivityFeed orgId={orgId} childId={childId} userRole="specialist" />
            </section>
            <GuardiansTab
              orgId={orgId}
              childId={childId}
              childDetail={childDetail}
              t={t}
              formatShortDate={formatShortDate}
            />
          </div>
        )}

        {activeTab === 'intake' && <IntakeTab orgId={orgId} childId={childId} />}
      </div>

      {showAIReport && (
        <AIReportBuilder
          orgId={orgId}
          childId={childId}
          childName={childDetail.name}
          childAge={childDetail.age}
          locale={locale as 'ru' | 'en' | 'ky'}
          onClose={() => setShowAIReport(false)}
          onSent={() => {
            setShowAIReport(false)
            setAIReportSent(true)
          }}
        />
      )}

      {aiReportSent && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-3 bg-green-600 text-white text-sm font-medium rounded-xl shadow-lg animate-in fade-in slide-in-from-bottom-2">
          <Sparkles className="w-4 h-4" />
          {tAIReport('sentSuccess')}
        </div>
      )}
    </div>
  )
}
