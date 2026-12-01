import { useState, type MouseEvent } from 'react'
import {
  Plus,
  Trash2,
  ClipboardList,
  ChevronRight,
  Clock,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Lock,
  Unlock,
} from 'lucide-react'
import type { Assignment, TimeT } from './types'
import { formatDate, pluralChildren, relativeTime } from './utils'

export function AssignmentsTab({
  t,
  locale,
  assignments,
  isOwner,
  selectedId,
  onSelect,
  onDelete,
  onToggleStatus,
  onNew,
  onPrefetch,
}: {
  t: TimeT
  locale: string
  assignments: Assignment[]
  isOwner: boolean
  selectedId?: string
  onSelect: (a: Assignment) => void
  onDelete: (a: Assignment) => void
  onToggleStatus: (a: Assignment) => void
  onNew: () => void
  onPrefetch?: (a: Assignment) => void
}) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

  const toggleExpand = (id: string, e: MouseEvent) => {
    e.stopPropagation()
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (assignments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
        <div className="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center mb-3">
          <ClipboardList className="w-6 h-6 text-primary-400" />
        </div>
        <p className="text-sm font-medium text-gray-700 mb-1">{t('noAssignments')}</p>
        <p className="text-xs text-gray-400 mb-4">{t('createFirstAssignment')}</p>
        {isOwner && (
          <button
            onClick={onNew}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-primary-700 bg-primary-50 border border-primary-200 rounded-xl hover:bg-primary-100 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('newAssignment')}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="p-4 space-y-2">
      {assignments.map((a) => {
        const isExpanded = expandedIds.has(a.id)
        const hasTaskList = a.taskTitles.length > 0

        return (
          <div
            key={a.id}
            className={`rounded-xl border transition-all overflow-hidden ${selectedId === a.id ? 'border-primary-200 bg-primary-50/60' : 'border-gray-100 bg-white hover:border-gray-200 hover:shadow-sm'}`}
          >
            {/* Main row */}
            <div
              onClick={() => onSelect(a)}
              onMouseEnter={() => onPrefetch?.(a)}
              className="flex items-center gap-3 p-4 cursor-pointer"
            >
              {/* Status dot */}
              <div
                className={`w-2 h-2 rounded-full shrink-0 ${a.status === 'active' ? 'bg-green-400' : 'bg-gray-300'}`}
              />

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {a.contentRoadmapIds.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-700 shrink-0">
                      <BookOpen className="w-3 h-3" />
                      {t('program')}
                    </span>
                  )}
                  <p
                    className={`text-sm font-semibold truncate ${selectedId === a.id ? 'text-primary-800' : 'text-gray-800'}`}
                  >
                    {a.title}
                  </p>
                </div>

                {/* Truncated task preview when collapsed */}
                {hasTaskList && !isExpanded && (
                  <p className="text-xs text-gray-400 mt-0.5 truncate">
                    {a.taskTitles.slice(0, 3).join(' · ')}
                    {a.taskTitles.length > 3 && ` +${a.taskTitles.length - 3}`}
                  </p>
                )}

                <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                  {a.assignedAt && (
                    <span className="text-xs text-gray-400">
                      {relativeTime(a.assignedAt, t, locale)}
                    </span>
                  )}
                  {a.dueDate && (
                    <span className="text-xs flex items-center gap-1 text-amber-600">
                      <Clock className="w-3 h-3" />
                      {t('dueDateUntil', { date: formatDate(a.dueDate, locale) })}
                    </span>
                  )}
                  <span className="text-xs text-gray-400">{pluralChildren(a.childCount, t)}</span>
                </div>
              </div>

              {/* Action buttons — always visible for isOwner */}
              <div className="flex items-center gap-0.5 shrink-0">
                {isOwner && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onToggleStatus(a)
                      }}
                      className="p-1.5 text-gray-300 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                      title={a.status === 'active' ? t('closeAccept') : t('openAccept')}
                    >
                      {a.status === 'active' ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onDelete(a)
                      }}
                      className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      title={t('removeAssignment')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                {/* Expand/collapse task list */}
                {hasTaskList && (
                  <button
                    onClick={(e) => toggleExpand(a.id, e)}
                    className="p-1.5 text-gray-300 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                    title={isExpanded ? t('collapseTasks') : t('expandTasks')}
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
                {!hasTaskList && (
                  <ChevronRight
                    className={`w-4 h-4 transition-colors ${selectedId === a.id ? 'text-primary-400' : 'text-gray-300'}`}
                  />
                )}
              </div>
            </div>

            {/* Expanded task list */}
            {isExpanded && hasTaskList && (
              <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-3 space-y-1.5">
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">
                  {t('tasksInAssignment', { count: a.taskTitles.length })}
                </p>
                {a.taskTitles.map((title, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span className="text-xs text-gray-700 leading-5">{title}</span>
                  </div>
                ))}
                <button
                  onClick={() => onSelect(a)}
                  className="mt-2 w-full flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-primary-700 bg-primary-50 border border-primary-200 rounded-lg hover:bg-primary-100 transition-colors"
                >
                  <ChevronRight className="w-3 h-3" />
                  {t('viewSubmissions')}
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
