'use client'

import { formatDate } from './utils'
import { Skeleton } from './ui'
import { SubmissionCard } from './SubmissionCard'
import {
  Trash2,
  Clock,
  BookOpen,
  ArrowLeft,
  Lock,
  Unlock,
  FileText,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Eye,
} from 'lucide-react'
import type { GroupsCtx } from './useGroupsPage'

export function AssignmentDetailSection({ ctx }: { ctx: GroupsCtx }) {
  const {
    assignmentDetail,
    assignmentDetailLoading,
    canManageGroup,
    expandedRoadmapIds,
    handleDeleteAssignment,
    handlePreviewTask,
    handleToggleAssignmentStatus,
    locale,
    selectedGroup,
    setAssignmentDetail,
    setExpandedRoadmapIds,
    setFeedbackInput,
    setGradeTarget,
    setGradeValue,
    setLightboxUrl,
    setSelectedGroup,
    setSubmissionFilter,
    submissionFilter,
    t,
    tAssign,
  } = ctx

  return (
    <>
      {/* ── Assignment Detail (full screen) ─────────────────────────────── */}
      {selectedGroup && (assignmentDetailLoading || assignmentDetail) && (
        <div className="fixed inset-0 z-[60] bg-white flex flex-col">
          {/* Header */}
          <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 shrink-0">
            <button
              onClick={() => {
                setAssignmentDetail(null)
              }}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('back')}
            </button>
            {assignmentDetail && (
              <>
                <span className="text-gray-200">|</span>
                <div className="hidden md:flex items-center gap-2 text-xs text-gray-400 shrink-0">
                  <button
                    onClick={() => {
                      setAssignmentDetail(null)
                      setSelectedGroup(null)
                    }}
                    className="hover:text-gray-700 transition-colors"
                  >
                    {t('title')}
                  </button>
                  <span>/</span>
                  <button
                    onClick={() => setAssignmentDetail(null)}
                    className="hover:text-gray-700 transition-colors max-w-[140px] truncate"
                    title={assignmentDetail.groupName}
                  >
                    {assignmentDetail.groupName}
                  </button>
                  <span>/</span>
                </div>
                <div
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: selectedGroup.color }}
                />
                <span className="text-sm text-gray-400 shrink-0 hidden sm:block">
                  {assignmentDetail.groupName} ›
                </span>
                <h2 className="font-semibold text-gray-900 truncate flex-1 min-w-0">
                  {assignmentDetail.title}
                </h2>
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  {assignmentDetail.dueDate && (
                    <span className="hidden sm:flex items-center gap-1 text-xs text-gray-400 bg-gray-50 px-2.5 py-1 rounded-full">
                      <Clock className="w-3 h-3" />
                      {t('dueDateUntil', { date: formatDate(assignmentDetail.dueDate, locale) })}
                    </span>
                  )}
                  <span
                    className={`text-xs font-medium px-2.5 py-1 rounded-full ${assignmentDetail.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}
                  >
                    {assignmentDetail.status === 'active' ? t('statusActive') : t('statusClosed')}
                  </span>
                  {canManageGroup(selectedGroup) && (
                    <>
                      <button
                        onClick={() => handleToggleAssignmentStatus(assignmentDetail)}
                        className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        title={
                          assignmentDetail.status === 'active' ? t('closeAccept') : t('openAccept')
                        }
                      >
                        {assignmentDetail.status === 'active' ? (
                          <Lock className="w-4 h-4" />
                        ) : (
                          <Unlock className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        onClick={() => {
                          handleDeleteAssignment(assignmentDetail)
                        }}
                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {assignmentDetailLoading ? (
            <div className="flex-1 w-full max-w-5xl mx-auto space-y-4 p-4 sm:p-6 lg:p-8">
              <Skeleton className="h-24" />
              <Skeleton className="h-64" />
            </div>
          ) : assignmentDetail ? (
            <div className="flex-1 overflow-hidden flex flex-col">
              <div className="flex-1 overflow-y-auto">
                <div className="max-w-4xl mx-auto px-4 py-5 sm:px-6">
                  <div className="mb-4">
                    <button
                      onClick={() => setAssignmentDetail(null)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      {t('back')} {t('tabAssignments').toLowerCase()}
                    </button>
                  </div>
                  {assignmentDetail.description && (
                    <div className="mb-5 p-4 bg-gray-50 rounded-xl border border-gray-100 text-sm text-gray-700 leading-relaxed">
                      {assignmentDetail.description}
                    </div>
                  )}

                  {/* Direct tasks breakdown */}
                  {assignmentDetail.taskTitles && assignmentDetail.taskTitles.length > 0 && (
                    <div className="mb-5 rounded-xl border border-primary-100 bg-primary-50/40 overflow-hidden">
                      <div className="flex items-center gap-2 px-4 py-3 border-b border-primary-100">
                        <FileText className="w-4 h-4 text-primary-500 shrink-0" />
                        <span className="text-sm font-semibold text-primary-800">
                          {t('tasksLabel')}
                        </span>
                        <span className="ml-auto text-xs text-primary-400">
                          {assignmentDetail.taskTitles.length}
                        </span>
                      </div>
                      <ul className="px-4 py-3 space-y-2">
                        {assignmentDetail.taskTitles.map((title, i) => {
                          const taskId = assignmentDetail.contentTaskIds?.[i]
                          return (
                            <li key={i} className="flex items-center gap-3">
                              <span className="shrink-0 w-5 h-5 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center font-semibold text-[11px]">
                                {i + 1}
                              </span>
                              <span className="flex-1 text-sm text-primary-900">{title}</span>
                              {taskId && (
                                <button
                                  type="button"
                                  onClick={() => handlePreviewTask(taskId)}
                                  className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-primary-600 bg-white border border-primary-200 hover:bg-primary-50 transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  {tAssign('previewLabel')}
                                </button>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )}

                  {/* Roadmap breakdown */}
                  {assignmentDetail.roadmaps && assignmentDetail.roadmaps.length > 0 && (
                    <div className="mb-5 rounded-xl border border-purple-100 bg-purple-50/40 overflow-hidden">
                      <div className="flex items-center gap-2 px-4 py-3 border-b border-purple-100">
                        <BookOpen className="w-4 h-4 text-purple-500 shrink-0" />
                        <span className="text-sm font-semibold text-purple-800">
                          {t('programsLabel')}
                        </span>
                        <span className="ml-auto text-xs text-purple-400">
                          {assignmentDetail.roadmaps.length}
                        </span>
                      </div>
                      {assignmentDetail.roadmaps.map((roadmap) => {
                        const isOpen = expandedRoadmapIds.has(roadmap.id)
                        return (
                          <div
                            key={roadmap.id}
                            className="border-b border-purple-100 last:border-0"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedRoadmapIds((prev) => {
                                  const next = new Set(prev)
                                  if (next.has(roadmap.id)) next.delete(roadmap.id)
                                  else next.add(roadmap.id)
                                  return next
                                })
                              }}
                              className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-purple-50 transition-colors"
                            >
                              <ListChecks className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                              <span className="flex-1 text-sm font-medium text-purple-900 truncate">
                                {roadmap.name}
                              </span>
                              <span className="text-xs text-purple-400 shrink-0 mr-1">
                                {roadmap.taskTitles.length}
                              </span>
                              {isOpen ? (
                                <ChevronUp className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                              )}
                            </button>
                            {isOpen && roadmap.taskTitles.length > 0 && (
                              <ul className="px-4 pb-3 space-y-1">
                                {roadmap.taskTitles.map((title, i) => {
                                  const taskId = roadmap.taskIds?.[i]
                                  return (
                                    <li
                                      key={i}
                                      className="flex items-center gap-2 text-xs text-purple-800"
                                    >
                                      <span className="shrink-0 w-4 h-4 rounded-full bg-purple-100 text-purple-500 flex items-center justify-center font-semibold text-[10px]">
                                        {i + 1}
                                      </span>
                                      <span className="flex-1">{title}</span>
                                      {taskId && (
                                        <button
                                          type="button"
                                          onClick={() => handlePreviewTask(taskId)}
                                          className="shrink-0 p-1 rounded text-purple-400 hover:text-purple-600 hover:bg-purple-100 transition-colors"
                                          title={tAssign('previewLabel')}
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </li>
                                  )
                                })}
                              </ul>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Progress bar */}
                  {(() => {
                    const submitted = assignmentDetail.submissions.filter(
                      (s) => s.status !== 'pending'
                    ).length
                    const graded = assignmentDetail.submissions.filter(
                      (s) => s.status === 'graded'
                    ).length
                    const total = assignmentDetail.submissions.length
                    const pct = total > 0 ? Math.round((submitted / total) * 100) : 0
                    return (
                      <div className="mb-5 p-4 bg-white rounded-xl border border-gray-100">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-semibold text-gray-700">
                            {t('progressSubmission')}
                          </span>
                          <span className="text-sm font-bold text-gray-900">
                            {submitted}/{total}
                          </span>
                        </div>
                        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary-500 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
                          <span>
                            <span className="inline-block w-2 h-2 rounded-full bg-gray-300 mr-1" />
                            {total - submitted} {t('awaiting')}
                          </span>
                          <span>
                            <span className="inline-block w-2 h-2 rounded-full bg-blue-400 mr-1" />
                            {submitted - graded} {t('underReview')}
                          </span>
                          <span>
                            <span className="inline-block w-2 h-2 rounded-full bg-green-400 mr-1" />
                            {graded} {t('reviewed')}
                          </span>
                        </div>
                      </div>
                    )
                  })()}

                  {/* Filter tabs */}
                  <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 sm:flex sm:items-center">
                    {[
                      {
                        key: 'all' as const,
                        label: t('filterAll'),
                        count: assignmentDetail.submissions.length,
                      },
                      {
                        key: 'pending' as const,
                        label: t('filterPending'),
                        count: assignmentDetail.submissions.filter((s) => s.status === 'pending')
                          .length,
                      },
                      {
                        key: 'submitted' as const,
                        label: t('filterSubmitted'),
                        count: assignmentDetail.submissions.filter((s) => s.status === 'submitted')
                          .length,
                      },
                      {
                        key: 'graded' as const,
                        label: t('filterGraded'),
                        count: assignmentDetail.submissions.filter((s) => s.status === 'graded')
                          .length,
                      },
                    ].map(({ key, label, count }) => (
                      <button
                        key={key}
                        onClick={() => setSubmissionFilter(key)}
                        className={`flex min-w-0 items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all sm:flex-1 ${submissionFilter === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                      >
                        {label}
                        {count > 0 && (
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-full ${submissionFilter === key ? 'bg-primary-100 text-primary-700' : 'bg-gray-200 text-gray-500'}`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Submission cards */}
                  <div className="space-y-3">
                    {assignmentDetail.submissions
                      .filter((s) => submissionFilter === 'all' || s.status === submissionFilter)
                      .map((sub) => (
                        <SubmissionCard
                          key={sub.childId}
                          t={t}
                          locale={locale}
                          submission={sub}
                          groupColor={selectedGroup.color}
                          isOwner={canManageGroup(selectedGroup)}
                          onGrade={() => {
                            setGradeTarget(sub)
                            setGradeValue(sub.grade || 'approved')
                            setFeedbackInput(sub.feedback || '')
                          }}
                          onViewImage={setLightboxUrl}
                        />
                      ))}
                    {assignmentDetail.submissions.filter(
                      (s) => submissionFilter === 'all' || s.status === submissionFilter
                    ).length === 0 && (
                      <div className="text-center py-12 text-gray-400 text-sm">
                        {t('noRecordsInCategory')}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </>
  )
}
