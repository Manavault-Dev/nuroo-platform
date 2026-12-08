import { type MouseEvent } from 'react'
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  UserCircle,
  ClipboardList,
  ChevronRight,
  BookOpen,
} from 'lucide-react'
import type { Group, TimeT } from './types'
import { relativeTime } from './utils'

export function StatusBadge({
  status,
  t,
}: {
  status: 'pending' | 'submitted' | 'graded' | 'approved' | 'needs_revision'
  t: TimeT
}) {
  const key =
    status === 'pending'
      ? 'statusPending'
      : status === 'submitted'
        ? 'statusSubmitted'
        : status === 'graded'
          ? 'statusGraded'
          : status === 'approved'
            ? 'statusApproved'
            : 'statusNeedsRevision'
  const map: Record<string, string> = {
    pending: 'bg-gray-100 text-gray-600',
    submitted: 'bg-blue-100 text-blue-700',
    graded: 'bg-green-100 text-green-700',
    approved: 'bg-green-100 text-green-700',
    needs_revision: 'bg-amber-100 text-amber-700',
  }
  const cls = map[status] ?? map.pending
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${cls}`}
    >
      {t(key)}
    </span>
  )
}

export function GroupCard({
  group,
  t,
  locale,
  isSelected,
  onClick,
  onEdit,
  onDelete,
  onAssign,
  canManage,
}: {
  group: Group
  t: TimeT
  locale: string
  isSelected: boolean
  onClick: () => void
  onEdit: (e: MouseEvent) => void
  onDelete: (e: MouseEvent) => void
  onAssign?: (e: MouseEvent) => void
  canManage: boolean
}) {
  const recentAssignments = group.lastAssignedTaskTitles ?? []
  const hasRecentAssignments = recentAssignments.length > 0

  return (
    <div
      onClick={onClick}
      className={`group relative self-start cursor-pointer bg-white rounded-3xl border shadow-sm transition-all duration-200 overflow-hidden ${isSelected ? 'border-primary-300 shadow-md ring-2 ring-primary-100' : 'border-gray-100 hover:-translate-y-0.5 hover:border-gray-200 hover:shadow-md'}`}
    >
      <div
        className="h-16 w-full"
        style={{ background: `linear-gradient(135deg, ${group.color}33, ${group.color}0d)` }}
      />
      <div className="px-5 pb-5 -mt-8">
        <div className="flex items-end justify-between gap-3 mb-3">
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white shadow-md ring-4 ring-white"
            style={{ color: group.color }}
          >
            <Users className="h-7 w-7" aria-hidden="true" />
          </span>
          {canManage && (
            <div className="flex items-center gap-0.5 opacity-100 transition-opacity shrink-0 sm:opacity-0 sm:group-hover:opacity-100">
              <button
                onClick={onEdit}
                className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-colors"
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                onClick={onDelete}
                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0">
            <h3 className="text-[17px] font-bold text-gray-900 truncate pr-2">{group.name}</h3>
            {group.ownerName && (
              <div className="flex items-center gap-1 mt-0.5">
                <UserCircle className="w-3 h-3 text-gray-400 shrink-0" />
                <span className="text-xs text-gray-500 truncate">{group.ownerName}</span>
              </div>
            )}
          </div>
        </div>

        {group.description && (
          <p className="text-xs text-gray-400 mb-3 line-clamp-1">{group.description}</p>
        )}

        {hasRecentAssignments ? (
          <div className="mb-3 rounded-xl border border-gray-100 bg-gray-50/70 overflow-hidden">
            {/* Header row */}
            <div className="flex items-center gap-2 px-3 pt-2.5 pb-1.5">
              <BookOpen className="w-3 h-3 text-primary-400 shrink-0" />
              <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest flex-1">
                {t('lastAssignment')}
              </span>
              {group.lastAssignedAt && (
                <span className="text-[10px] text-gray-400 tabular-nums">
                  {relativeTime(group.lastAssignedAt, t, locale)}
                </span>
              )}
            </div>
            {/* Task list */}
            <ul className="px-3 pb-2.5 space-y-1">
              {recentAssignments.slice(0, 2).map((title, i) => (
                <li key={i} className="flex items-center gap-2 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-400 shrink-0" />
                  <span className="text-xs text-gray-700 font-medium truncate">{title}</span>
                </li>
              ))}
              {recentAssignments.length > 2 && (
                <li className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-300 shrink-0" />
                  <span className="text-[11px] text-gray-400">
                    +{recentAssignments.length - 2} {t('moreTasks')}
                  </span>
                </li>
              )}
            </ul>
          </div>
        ) : (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-gray-100">
                <ClipboardList className="h-4 w-4 text-gray-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gray-700">{t('noAssignmentsYet')}</p>
                <p className="text-[11px] text-gray-400 truncate">{t('assignTask')}</p>
              </div>
            </div>
            {canManage && onAssign && (
              <button
                onClick={onAssign}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-primary-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-primary-700 hover:bg-primary-50 transition-colors"
              >
                <Plus className="h-3 w-3" />
                {t('taskShort')}
              </button>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">
            <Users className="w-3.5 h-3.5" />
            <span>{t('childCount', { count: group.childCount ?? 0 })}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {hasRecentAssignments && canManage && onAssign && (
              <button
                onClick={onAssign}
                className="flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-primary-700 bg-primary-50 rounded-full hover:bg-primary-100 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
              >
                <Plus className="w-3 h-3" />
                {t('taskShort')}
              </button>
            )}
            <div className="flex items-center gap-0.5 text-xs text-gray-400 group-hover:text-primary-600 transition-colors font-medium">
              {t('open')}
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
