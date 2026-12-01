'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useParams, useSearchParams } from 'next/navigation'
import { Link } from '@/i18n/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useAuth } from '@/lib/b2b/AuthContext'
import { PageSpinner } from '@/components/ui/Spinner'
import { apiClient, type ChildDetail, type TimelineResponse } from '@/lib/b2b/api'
import { ActivityFeed } from '@/components/b2b/ActivityFeed'
import { avatarGradient, initials } from '@/components/b2b/child/childAvatar'
import { StatChip } from '@/components/b2b/child/ChildStatChip'
import { OverviewTab } from '@/components/b2b/child/OverviewTab'
import { AssignmentsTab } from '@/components/b2b/child/AssignmentsTab'
import { GuardiansTab } from '@/components/b2b/child/GuardiansTab'
import { IntakeTab } from '@/components/b2b/child/IntakeTab'

import {
  ArrowLeft,
  CheckCircle,
  AlertCircle,
  Smile,
  Meh,
  Frown,
  User,
  Activity,
  FileText,
  BookOpen,
  Users,
  Award,
  ClipboardList,
  X,
  Sparkles,
  Loader2,
  Pencil,
  Check,
} from 'lucide-react'

const AIReportBuilder = dynamic(() =>
  import('@/components/b2b/AIReportBuilder').then((m) => ({ default: m.AIReportBuilder }))
)

// ── Tab types ─────────────────────────────────────────────────────────────────

type Tab = 'overview' | 'activity' | 'assignments' | 'guardians' | 'intake'

const TABS: { id: Tab; labelKey: string; icon: React.ReactNode }[] = [
  { id: 'overview', labelKey: 'tabOverview', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'activity', labelKey: 'tabActivity', icon: <Activity className="w-4 h-4" /> },
  { id: 'assignments', labelKey: 'tabAssignments', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'guardians', labelKey: 'tabGuardians', icon: <Users className="w-4 h-4" /> },
  { id: 'intake', labelKey: 'tabIntake', icon: <FileText className="w-4 h-4" /> },
]

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ChildDetailPage() {
  const router = useRouter()
  const params = useParams()
  const searchParams = useSearchParams()
  const { currentOrgId } = useAuth()
  const childId = params.childId as string
  const orgId = searchParams.get('orgId') || currentOrgId || ''

  const [childDetail, setChildDetail] = useState<ChildDetail | null>(null)
  const [timeline, setTimeline] = useState<TimelineResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<Tab>('overview')
  const [showAIReport, setShowAIReport] = useState(false)
  const [aiReportSent, setAIReportSent] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [savingName, setSavingName] = useState(false)

  const t = useTranslations('b2b.pages.childDetail')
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

  const formatDate = (d: string) => {
    const date = new Date(d)
    const now = new Date()
    const yest = new Date(now)
    yest.setDate(now.getDate() - 1)
    if (date.toDateString() === now.toDateString()) return t('today')
    if (date.toDateString() === yest.toDateString()) return t('yesterday')
    return date.toLocaleDateString(dateLocale, { month: 'short', day: 'numeric' })
  }

  const getFeedbackIcon = (mood: 'good' | 'ok' | 'hard') =>
    ({
      good: <Smile className="w-4 h-4 text-green-500" />,
      ok: <Meh className="w-4 h-4 text-amber-500" />,
      hard: <Frown className="w-4 h-4 text-red-500" />,
    })[mood]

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
                    <button
                      onClick={handleStartEditName}
                      className="shrink-0 p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                      title={t('editName')}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </h1>
                )}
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
                <StatChip
                  icon={<CheckCircle className="w-3.5 h-3.5" />}
                  label={t('tasksCompleted')}
                  value={childDetail.completedTasksCount}
                  color="teal"
                />
                {childDetail.speechStepNumber && (
                  <StatChip
                    icon={<Award className="w-3.5 h-3.5" />}
                    label={t('step')}
                    value={childDetail.speechStepNumber}
                    color="blue"
                  />
                )}
                {childDetail.parentInfo ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 border border-green-100 px-2.5 py-1 rounded-full">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full inline-block" />
                    {t('parentConnected')}
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-100 border border-gray-200 px-2.5 py-1 rounded-full">
                    {t('noGuardianLinked')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Tab nav */}
          <div className="flex items-center gap-1 -mb-px overflow-x-auto">
            {TABS.map((tab) => (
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
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Tab content ────────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'overview' && (
          <OverviewTab
            orgId={orgId}
            childId={childId}
            childDetail={childDetail}
            timeline={timeline}
            formatDate={formatDate}
            formatShortDate={formatShortDate}
            getFeedbackIcon={getFeedbackIcon}
            t={t}
          />
        )}

        {activeTab === 'activity' && (
          <div className="max-w-4xl">
            <ActivityFeed orgId={orgId} childId={childId} userRole="specialist" />
          </div>
        )}

        {activeTab === 'assignments' && (
          <AssignmentsTab orgId={orgId} childId={childId} t={t} formatShortDate={formatShortDate} />
        )}

        {activeTab === 'guardians' && (
          <GuardiansTab
            orgId={orgId}
            childId={childId}
            childDetail={childDetail}
            t={t}
            formatShortDate={formatShortDate}
          />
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
