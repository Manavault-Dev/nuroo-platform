'use client'

import { useEffect, useState } from 'react'
import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient, type Branch } from '@/lib/b2b/api'
import {
  BookOpen,
  Loader2,
  Plus,
  Users,
  Calendar,
  MapPin,
  Video,
  Clock,
  ChevronRight,
  AlertCircle,
  Ban,
  Rocket,
  Trash2,
  GitBranch,
} from 'lucide-react'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { EmptyState, IconBadge, primaryButtonClass } from '@/components/ui/soft'

type CohortStatus = 'draft' | 'open' | 'full' | 'in_progress' | 'completed' | 'cancelled'

interface Cohort {
  id: string
  title: string
  description: string
  category: string | null
  branchId: string | null
  format: 'online' | 'offline'
  startDate: string
  endDate: string
  price: number
  currency: string
  maxParticipants: number
  enrolledCount: number
  status: CohortStatus
  instructorName: string | null
  ageMin: number | null
  ageMax: number | null
  coverUrl: string | null
  scheduleType: 'manual' | 'recurring'
}

const STATUS_BG: Record<CohortStatus, string> = {
  draft: 'bg-amber-100 text-amber-700',
  open: 'bg-emerald-100 text-emerald-700',
  full: 'bg-rose-100 text-rose-700',
  in_progress: 'bg-sky-100 text-sky-700',
  completed: 'bg-gray-100 text-gray-600',
  cancelled: 'bg-red-100 text-red-600',
}

function CohortCard({
  cohort,
  orgId,
  isAdmin,
  branchName,
  onCancel,
  onPublish,
  onDelete,
}: {
  cohort: Cohort
  orgId: string
  isAdmin: boolean
  branchName: string | null
  onCancel: (c: Cohort) => void
  onPublish: (c: Cohort) => void
  onDelete: (c: Cohort) => void
}) {
  const t = useTranslations('b2b.pages.courses')
  const statusBg = STATUS_BG[cohort.status]
  const spots = cohort.maxParticipants - cohort.enrolledCount
  const spotsPercent = Math.round((cohort.enrolledCount / cohort.maxParticipants) * 100)

  return (
    <Link
      href={`/b2b/courses/${cohort.id}?orgId=${orgId}`}
      className="block bg-white border border-gray-100 rounded-3xl shadow-sm hover:-translate-y-0.5 hover:shadow-md hover:border-primary-200 transition-all group"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3.5">
          <IconBadge
            icon={BookOpen}
            tone={cohort.format === 'online' ? 'sky' : 'violet'}
            size="lg"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusBg}`}>
                {t(`cohortStatus.${cohort.status}`)}
              </span>
              {cohort.category && (
                <span className="text-xs font-medium text-gray-500 border border-gray-200 px-2.5 py-1 rounded-full">
                  {cohort.category}
                </span>
              )}
              {cohort.ageMin != null && (
                <span className="text-xs text-gray-400">
                  {cohort.ageMin}–{cohort.ageMax ?? '∞'} лет
                </span>
              )}
              {branchName && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-purple-600 bg-purple-50 border border-purple-100 px-2.5 py-1 rounded-full">
                  <GitBranch className="w-3 h-3" />
                  {branchName}
                </span>
              )}
            </div>
            <h3 className="font-bold text-gray-900 text-[17px] truncate group-hover:text-primary-600 transition-colors">
              {cohort.title}
            </h3>
            {cohort.instructorName && (
              <p className="text-sm text-gray-500 mt-0.5">{cohort.instructorName}</p>
            )}
          </div>
          <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-primary-400 shrink-0 mt-1 transition-colors" />
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-gray-600">
          <span className="flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1.5">
            {cohort.format === 'online' ? (
              <Video className="w-3.5 h-3.5 text-blue-400" />
            ) : (
              <MapPin className="w-3.5 h-3.5 text-gray-400" />
            )}
            {t(`cohortFormat.${cohort.format}`)}
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-gray-400" />
            {cohort.startDate} — {cohort.endDate}
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1.5">
            <Clock className="w-3.5 h-3.5 text-gray-400" />
            {t(`cohortSchedule.${cohort.scheduleType}`)}
          </span>
        </div>

        {/* Enrollment bar */}
        <div className="mt-4">
          <div className="flex justify-between text-xs font-medium text-gray-500 mb-1.5">
            <span className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              {cohort.enrolledCount} / {cohort.maxParticipants}
            </span>
            <span>{spots > 0 ? t('spotsAvailable', { count: spots }) : t('spotsFull')}</span>
          </div>
          <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-primary-400 to-primary-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, spotsPercent)}%` }}
            />
          </div>
        </div>

        {/* Price */}
        <div className="mt-3 flex items-center justify-between">
          <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-bold text-gray-900">
            {cohort.price > 0 ? `${cohort.price.toLocaleString()} ${cohort.currency}` : t('free')}
          </span>
          {isAdmin && (
            <div className="flex items-center gap-2">
              {cohort.status === 'draft' && (
                <button
                  onClick={(e) => {
                    e.preventDefault()
                    onPublish(cohort)
                  }}
                  className="text-xs text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-full px-3 py-1.5 flex items-center gap-1 transition-colors font-semibold"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  {t('openEnrollment')}
                </button>
              )}
              {cohort.status !== 'cancelled' && cohort.status !== 'completed' && (
                <button
                  onClick={(e) => {
                    e.preventDefault()
                    onCancel(cohort)
                  }}
                  className="text-xs text-red-600 bg-red-50 hover:bg-red-100 rounded-full px-3 py-1.5 flex items-center gap-1 transition-colors font-semibold"
                >
                  <Ban className="w-3.5 h-3.5" />
                  {t('cancelCohort.confirm')}
                </button>
              )}
              {(cohort.status === 'cancelled' || cohort.status === 'completed') && (
                <button
                  onClick={(e) => {
                    e.preventDefault()
                    onDelete(cohort)
                  }}
                  className="text-xs text-red-600 bg-red-50 hover:bg-red-100 rounded-full px-3 py-1.5 flex items-center gap-1 transition-colors font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Удалить
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  )
}

export default function CoursesPage() {
  const t = useTranslations('b2b.pages.courses')
  const { orgId, isAdmin, isSpecialist, isLoading: authLoading } = usePageAuth()
  const [cohorts, setCohorts] = useState<Cohort[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [branchFilter, setBranchFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cancelModal, setCancelModal] = useState<Cohort | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [_publishing, setPublishing] = useState<string | null>(null)
  const [deleteModal, setDeleteModal] = useState<Cohort | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (authLoading || !orgId) return
    setLoading(true)
    apiClient
      .getCohorts(orgId, branchFilter ? { branchId: branchFilter } : undefined)
      .then((res) => {
        setCohorts(res.cohorts)
        setError(null)
      })
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false))
  }, [authLoading, orgId, branchFilter])

  useEffect(() => {
    if (!orgId) return
    apiClient
      .getBranches(orgId)
      .then((res) => setBranches(res.branches ?? []))
      .catch(() => setBranches([]))
  }, [orgId])

  const branchName = (branchId: string | null) =>
    branches.find((b) => b.id === branchId)?.name ?? null

  const handlePublish = async (cohort: Cohort) => {
    if (!orgId) return
    setPublishing(cohort.id)
    try {
      await apiClient.updateCohort(orgId, cohort.id, { status: 'open' })
      setCohorts((prev) =>
        prev.map((c) => (c.id === cohort.id ? { ...c, status: 'open' as const } : c))
      )
    } catch {
      setError(t('errorOpenEnrollment'))
    } finally {
      setPublishing(null)
    }
  }

  const handleCancel = async () => {
    if (!cancelModal || !orgId) return
    setCancelling(true)
    try {
      await apiClient.deleteCohort(orgId, cancelModal.id)
      setCohorts((prev) =>
        prev.map((c) => (c.id === cancelModal.id ? { ...c, status: 'cancelled' as const } : c))
      )
      setCancelModal(null)
    } catch {
      setError(t('errorCancelCohort'))
    } finally {
      setCancelling(false)
    }
  }

  const handleHardDelete = async () => {
    if (!deleteModal || !orgId) return
    setDeleting(true)
    try {
      await apiClient.hardDeleteCohort(orgId, deleteModal.id)
      setCohorts((prev) => prev.filter((c) => c.id !== deleteModal.id))
      setDeleteModal(null)
    } catch {
      setError('Не удалось удалить набор')
    } finally {
      setDeleting(false)
    }
  }

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
      </div>
    )
  }

  const activeCohorts = cohorts.filter((c) => c.status !== 'cancelled' && c.status !== 'completed')
  const archiveCohorts = cohorts.filter((c) => c.status === 'cancelled' || c.status === 'completed')

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      {/* Header */}
      {(isAdmin || isSpecialist) && (
        <div className="flex justify-end mb-6">
          <Link
            href={`/b2b/courses/new${orgId ? `?orgId=${orgId}` : ''}`}
            className={primaryButtonClass}
          >
            <Plus className="w-4 h-4" />
            {t('list.newCourse')}
          </Link>
        </div>
      )}

      {branches.length > 0 && (
        <div className="mb-5 flex w-fit items-center gap-2 rounded-2xl border border-gray-100 bg-white px-4 py-2 shadow-sm">
          <GitBranch className="w-4 h-4 text-purple-500" />
          <span className="text-sm text-gray-500">Филиал:</span>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded-xl bg-gray-50 px-3 py-1.5 text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-400"
          >
            <option value="">Все филиалы</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 mb-5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {cohorts.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          tone="rose"
          title={t('list.emptyTitle')}
          hint={t('list.emptyDescription')}
          action={
            isAdmin || isSpecialist ? (
              <Link
                href={`/b2b/courses/new${orgId ? `?orgId=${orgId}` : ''}`}
                className={primaryButtonClass}
              >
                <Plus className="w-4 h-4" />
                {t('list.createCourse')}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {activeCohorts.length > 0 && (
            <div>
              <div className="grid gap-3">
                {activeCohorts.map((c) => (
                  <CohortCard
                    key={c.id}
                    cohort={c}
                    orgId={orgId ?? ''}
                    isAdmin={isAdmin}
                    branchName={branchName(c.branchId)}
                    onCancel={setCancelModal}
                    onPublish={handlePublish}
                    onDelete={setDeleteModal}
                  />
                ))}
              </div>
            </div>
          )}

          {archiveCohorts.length > 0 && (
            <div>
              <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3 px-1">
                Архив
              </h2>
              <div className="grid gap-3 opacity-70">
                {archiveCohorts.map((c) => (
                  <CohortCard
                    key={c.id}
                    cohort={c}
                    orgId={orgId ?? ''}
                    isAdmin={isAdmin}
                    branchName={branchName(c.branchId)}
                    onCancel={setCancelModal}
                    onPublish={handlePublish}
                    onDelete={setDeleteModal}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {cancelModal && (
        <ConfirmModal
          title={t('cancelCohort.title')}
          subtitle={t('cancelCohort.subtitle')}
          description={
            <span>
              Набор <span className="font-semibold text-gray-900">«{cancelModal.title}»</span> будет
              отмечен как отменённый. Участники останутся в системе.
            </span>
          }
          confirmLabel={t('cancelCohort.confirm')}
          cancelLabel={t('cancelCohort.cancel')}
          loading={cancelling}
          onConfirm={handleCancel}
          onCancel={() => setCancelModal(null)}
        />
      )}

      {deleteModal && (
        <ConfirmModal
          title="Удалить набор навсегда?"
          subtitle="Это действие необратимо"
          description={
            <span>
              Набор <span className="font-semibold text-gray-900">«{deleteModal.title}»</span> и все
              связанные данные будут удалены без возможности восстановления.
            </span>
          }
          confirmLabel="Удалить навсегда"
          cancelLabel="Отмена"
          loading={deleting}
          onConfirm={handleHardDelete}
          onCancel={() => setDeleteModal(null)}
        />
      )}
    </div>
  )
}
