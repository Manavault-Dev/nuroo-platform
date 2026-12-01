'use client'

import { useEffect, useState, useCallback } from 'react'
import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { apiClient, type ChildTask } from '@/lib/b2b/api'
import {
  CheckCircle,
  Clock,
  AlertCircle,
  FileText,
  BookOpen,
  Tag,
  Plus,
  X,
  ThumbsUp,
  RotateCcw,
  Loader2,
} from 'lucide-react'
import { TaskRow } from '@/components/b2b/child/TaskRow'

// ── Tab: Assignments ──────────────────────────────────────────────────────────

export const DIFFICULTY_STYLES: Record<string, string> = {
  easy: 'bg-green-50  text-green-700  border-green-100',
  medium: 'bg-amber-50  text-amber-700  border-amber-100',
  hard: 'bg-red-50    text-red-700    border-red-100',
}

export function AssignmentsTab({
  orgId,
  childId,
  t,
  formatShortDate,
}: {
  orgId: string
  childId: string
  t: ReturnType<typeof useTranslations>
  formatShortDate: (d: string) => string
}) {
  // Already-assigned child tasks
  const [assigned, setAssigned] = useState<ChildTask[]>([])
  // Full task library from the org
  const [library, setLibrary] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [assigning, setAssigning] = useState<string | null>(null) // taskId being assigned
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  // Grading
  const [gradeTarget, setGradeTarget] = useState<ChildTask | null>(null)
  const [gradeValue, setGradeValue] = useState<'approved' | 'needs_revision'>('approved')
  const [feedbackInput, setFeedbackInput] = useState('')
  const [submittingGrade, setSubmittingGrade] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [childRes, libRes] = await Promise.all([
        apiClient.getChildTasks(orgId, childId),
        apiClient.getOrgContentTasks(orgId),
      ])
      setAssigned(childRes.tasks)
      setLibrary(libRes.tasks ?? [])
    } catch {
      /* noop */
    } finally {
      setLoading(false)
    }
  }, [orgId, childId])

  useEffect(() => {
    load()
  }, [load])

  // Tasks already assigned — keyed by title for dedup check
  const assignedTitles = new Set(assigned.map((t) => t.title.toLowerCase().trim()))

  // Filtered library (exclude already assigned, apply search)
  const filtered = library.filter((task) => {
    if (assignedTitles.has((task.title ?? '').toLowerCase().trim())) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      return (
        (task.title ?? '').toLowerCase().includes(q) ||
        (task.description ?? '').toLowerCase().includes(q) ||
        (task.category ?? '').toLowerCase().includes(q)
      )
    }
    return true
  })

  const handleAssign = async (task: any) => {
    setAssigning(task.id)
    setError('')
    try {
      await apiClient.createChildTask(orgId, childId, {
        title: task.title,
        description: task.description ?? undefined,
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToCreateTask'))
    } finally {
      setAssigning(null)
    }
  }

  const openGrade = (task: ChildTask) => {
    setGradeTarget(task)
    setGradeValue(task.grade === 'needs_revision' ? 'needs_revision' : 'approved')
    setFeedbackInput(task.feedback ?? '')
  }

  const handleSubmitGrade = async () => {
    if (!gradeTarget) return
    setSubmittingGrade(true)
    try {
      const res = await apiClient.reviewChildTask(orgId, childId, gradeTarget.id, {
        grade: gradeValue,
        feedback: feedbackInput.trim() || undefined,
      })
      setAssigned((prev) => prev.map((t) => (t.id === gradeTarget.id ? res.task : t)))
      setGradeTarget(null)
      setFeedbackInput('')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToCreateTask'))
    } finally {
      setSubmittingGrade(false)
    }
  }

  const pending = assigned.filter((t) => t.status !== 'completed')
  const completed = assigned.filter((t) => t.status === 'completed')

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
      {/* ── Left: task library ── */}
      <div className="xl:col-span-3 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">{t('taskLibrary')}</h3>
            <p className="text-xs text-gray-400 mt-0.5">{t('taskLibraryDescription')}</p>
          </div>
          {library.length === 0 && !loading && (
            <Link
              href={`/b2b/assignments?orgId=${orgId}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-600 hover:text-primary-700 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> {t('createTasks')}
            </Link>
          )}
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {/* Search */}
        {library.length > 0 && (
          <div className="relative">
            <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-300" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchTasksPlaceholder')}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none bg-white"
            />
          </div>
        )}

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-16 bg-white rounded-xl border border-gray-100 animate-pulse"
              />
            ))}
          </div>
        ) : library.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-10 text-center">
            <BookOpen className="w-9 h-9 text-gray-200 mx-auto mb-3" />
            <p className="text-sm font-semibold text-gray-500 mb-1">{t('emptyTaskLibrary')}</p>
            <p className="text-xs text-gray-400 mb-4">{t('emptyTaskLibraryDescription')}</p>
            <Link
              href={`/b2b/assignments?orgId=${orgId}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-500 text-white text-xs font-semibold rounded-xl hover:bg-primary-600 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> {t('goToAssignments')}
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-gray-400">
              {search ? t('noTaskSearchResults') : t('allTasksAssigned')}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((task: any) => {
              const isAssigning = assigning === task.id
              return (
                <div
                  key={task.id}
                  className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex items-start gap-4 hover:border-gray-200 transition-colors group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <p className="text-sm font-medium text-gray-900 truncate">{task.title}</p>
                      {task.difficulty && (
                        <span
                          className={`text-xs font-medium px-1.5 py-0.5 rounded border ${DIFFICULTY_STYLES[task.difficulty] ?? DIFFICULTY_STYLES.medium}`}
                        >
                          {t(
                            `difficulty${String(task.difficulty)[0].toUpperCase()}${String(task.difficulty).slice(1)}`
                          )}
                        </span>
                      )}
                      {task.category && (
                        <span className="text-xs text-gray-400 bg-gray-50 border border-gray-100 px-1.5 py-0.5 rounded">
                          {task.category}
                        </span>
                      )}
                      {task.estimatedDuration && (
                        <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                          <Clock className="w-3 h-3" />
                          {t('durationMinutes', { minutes: task.estimatedDuration })}
                        </span>
                      )}
                    </div>
                    {task.description && (
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                        {task.description}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => handleAssign(task)}
                    disabled={isAssigning}
                    className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-50 text-primary-600 border border-primary-100 text-xs font-semibold hover:bg-primary-500 hover:text-white hover:border-primary-500 transition-colors disabled:opacity-50"
                  >
                    {isAssigning ? (
                      <span className="w-3.5 h-3.5 border border-current border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    {t('assign')}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Right: assigned tasks ── */}
      <div className="xl:col-span-2 space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{t('assignedToChild')}</h3>
          <p className="text-xs text-gray-400 mt-0.5">{t('assignedToChildDescription')}</p>
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-14 bg-white rounded-xl border border-gray-100 animate-pulse"
              />
            ))}
          </div>
        ) : assigned.length === 0 ? (
          <div className="bg-white rounded-3xl border-2 border-dashed border-gray-200 p-8 text-center">
            <CheckCircle className="w-8 h-8 text-gray-200 mx-auto mb-2" />
            <p className="text-xs text-gray-400">{t('noAssignmentsYet')}</p>
          </div>
        ) : (
          <>
            {/* Pending */}
            {pending.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span className="text-xs font-semibold text-gray-500">
                    {t('pendingCount', { count: pending.length })}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {pending.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      formatShortDate={formatShortDate}
                      t={t}
                      onGrade={() => openGrade(task)}
                    />
                  ))}
                </div>
              </div>
            )}
            {/* Completed */}
            {completed.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <CheckCircle className="w-3.5 h-3.5 text-green-500" />
                  <span className="text-xs font-semibold text-gray-500">
                    {t('completedCount', { count: completed.length })}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {completed.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      formatShortDate={formatShortDate}
                      t={t}
                      onGrade={() => openGrade(task)}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Grade modal ─────────────────────────────────────────────────── */}
      {gradeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
          onClick={() => setGradeTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{t('gradeWork')}</h3>
                <p className="text-sm text-gray-500 mt-0.5">{gradeTarget.title}</p>
              </div>
              <button
                onClick={() => setGradeTarget(null)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(gradeTarget.submissionText || gradeTarget.fileUrl) && (
              <div className="mb-5 p-4 bg-blue-50 border border-blue-100 rounded-xl">
                <p className="text-xs font-semibold text-blue-600 mb-1.5 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  {t('studentAnswer')}
                </p>
                {gradeTarget.submissionText && (
                  <p className="text-sm text-blue-900 leading-relaxed">
                    {gradeTarget.submissionText}
                  </p>
                )}
                {gradeTarget.fileUrl && (
                  <a
                    href={gradeTarget.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block mt-2 text-xs text-blue-600 underline"
                  >
                    {gradeTarget.fileUrl}
                  </a>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 mb-5">
              <button
                onClick={() => setGradeValue('approved')}
                className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${gradeValue === 'approved' ? 'border-green-500 bg-green-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <ThumbsUp
                  className={`w-5 h-5 ${gradeValue === 'approved' ? 'text-green-600' : 'text-gray-400'}`}
                />
                <span
                  className={`text-sm font-semibold ${gradeValue === 'approved' ? 'text-green-700' : 'text-gray-600'}`}
                >
                  {t('approve')}
                </span>
              </button>
              <button
                onClick={() => setGradeValue('needs_revision')}
                className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${gradeValue === 'needs_revision' ? 'border-amber-500 bg-amber-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <RotateCcw
                  className={`w-5 h-5 ${gradeValue === 'needs_revision' ? 'text-amber-600' : 'text-gray-400'}`}
                />
                <span
                  className={`text-sm font-semibold ${gradeValue === 'needs_revision' ? 'text-amber-700' : 'text-gray-600'}`}
                >
                  {t('needsRevision')}
                </span>
              </button>
            </div>

            <div className="mb-5">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                {t('feedbackLabel')}{' '}
                <span className="text-xs text-gray-400 font-normal">{t('feedbackOptional')}</span>
              </label>
              <textarea
                value={feedbackInput}
                onChange={(e) => setFeedbackInput(e.target.value)}
                rows={3}
                placeholder={t('feedbackPlaceholder')}
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none resize-none"
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setGradeTarget(null)}
                className="flex-1 px-4 py-2.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleSubmitGrade}
                disabled={submittingGrade}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white rounded-xl transition-colors disabled:opacity-50 ${gradeValue === 'approved' ? 'bg-green-600 hover:bg-green-700' : 'bg-amber-600 hover:bg-amber-700'}`}
              >
                {submittingGrade ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : gradeValue === 'approved' ? (
                  <ThumbsUp className="w-4 h-4" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                {gradeValue === 'approved' ? t('approve') : t('needsRevision')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
