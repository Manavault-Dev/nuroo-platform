'use client'

import { CheckSquare, Trash2, Edit2, Eye, Loader2, Users2, Calendar, Check } from 'lucide-react'
import { contentManagementStyles as s } from '../ContentManagement.styles'
import type { ContentCtx } from './useContentManagement'
import { ITEMS_PAGE_SIZE } from './contentManagementHelpers'

export function TaskSplitPanel({ ctx }: { ctx: ContentCtx }) {
  const {
    assignDueDate,
    assignSuccess,
    assigning,
    currentItems,
    handleAssign,
    handleDelete,
    handleEdit,
    hasMoreItems,
    loadingGroups,
    orgGroups,
    selectedGroupIds,
    selectedTask,
    setAssignDueDate,
    setAssignSuccess,
    setPreviewTask,
    setSelectedGroupIds,
    setSelectedTask,
    setVisibleItemCount,
    showSplitPanel,
    t,
    toggleGroup,
    visibleItems,
  } = ctx

  return (
    <>
      {/* ── SPLIT PANEL: org mode tasks ── */}
      {showSplitPanel && currentItems.length > 0 && (
        <div className={s.splitPanel}>
          {/* Left: task cards */}
          <div className={s.taskGrid}>
            {visibleItems.map((task) => {
              const isSelected = selectedTask?.id === task.id
              return (
                <div
                  key={task.id}
                  onClick={() => {
                    setSelectedTask(task)
                    setSelectedGroupIds(new Set())
                    setAssignDueDate('')
                    setAssignSuccess(false)
                  }}
                  className={s.taskCard(isSelected)}
                >
                  <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="line-clamp-2 break-words text-sm font-semibold leading-5 text-gray-900">
                        {task.title || t('untitled')}
                      </h3>
                      {task.description && (
                        <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                          {task.description}
                        </p>
                      )}
                    </div>
                    <div
                      className="flex items-center gap-1 flex-shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewTask(task)}
                        className={s.iconButton}
                        title={t('previewLabel')}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(task)}
                        className={s.iconButton}
                        title={t('edit')}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete('tasks', task.id)}
                        className={s.dangerIconButton}
                        title={t('delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {task.category && <span className={s.metadataBadge}>{task.category}</span>}
                    {task.difficulty && (
                      <span className={s.difficultyBadge(task.difficulty)}>
                        {t(
                          task.difficulty === 'easy'
                            ? 'difficultyEasy'
                            : task.difficulty === 'medium'
                              ? 'difficultyMedium'
                              : 'difficultyHard'
                        )}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
            {hasMoreItems && (
              <div className="flex flex-col items-center gap-2 pt-2 md:col-span-2 2xl:col-span-3">
                <p className={s.helperText}>
                  {t('showingItems', { visible: visibleItems.length, total: currentItems.length })}
                </p>
                <button
                  type="button"
                  onClick={() => setVisibleItemCount((count) => count + ITEMS_PAGE_SIZE)}
                  className={s.showMoreButton}
                >
                  {t('showMore')}
                </button>
              </div>
            )}
          </div>

          {/* Right: group assignment panel */}
          <div className="min-w-0 lg:w-80 lg:flex-shrink-0">
            <div className="overflow-hidden rounded-xl border border-gray-100 bg-white lg:sticky lg:top-20">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
                <Users2 className="w-4 h-4 text-primary-600" />
                <span className="text-sm font-semibold text-gray-800">{t('assignToGroups')}</span>
              </div>

              {!selectedTask ? (
                <div className="px-4 py-8 text-center">
                  <div className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-3">
                    <CheckSquare className="w-5 h-5 text-gray-300" />
                  </div>
                  <p className="text-sm text-gray-400">{t('selectTaskLeft')}</p>
                </div>
              ) : (
                <div className="p-4 space-y-4">
                  {/* Selected task preview */}
                  <div className="bg-primary-50 rounded-lg px-3 py-2">
                    <p className="text-[11px] font-semibold text-primary-600 uppercase tracking-wide mb-0.5">
                      {t('taskLabel')}
                    </p>
                    <p className="text-sm font-medium text-primary-900 line-clamp-2">
                      {selectedTask.title}
                    </p>
                  </div>

                  {/* Groups checklist */}
                  <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                      {t('groupsLabel')}
                    </p>
                    {loadingGroups ? (
                      <div className="flex items-center gap-2 text-gray-400 text-sm">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t('loadingGroups')}</span>
                      </div>
                    ) : orgGroups.length === 0 ? (
                      <p className="text-sm text-gray-400">{t('noGroupsForAssign')}</p>
                    ) : (
                      <div className="space-y-1.5">
                        {orgGroups.map((group) => {
                          const checked = selectedGroupIds.has(group.id)
                          return (
                            <label key={group.id} className={s.groupOption(checked)}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleGroup(group.id)}
                                className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                              />
                              <span
                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                style={{ background: group.color || '#94a3b8' }}
                              />
                              <span className="text-sm text-gray-800 truncate flex-1">
                                {group.name}
                              </span>
                            </label>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Due date */}
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {t('dueDateLabel')}
                    </label>
                    <input
                      type="date"
                      value={assignDueDate}
                      onChange={(e) => setAssignDueDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>

                  {/* Assign button */}
                  <button
                    type="button"
                    onClick={handleAssign}
                    disabled={assigning || selectedGroupIds.size === 0}
                    className={s.assignButton(assignSuccess)}
                  >
                    {assigning ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t('assigning')}</span>
                      </>
                    ) : assignSuccess ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>{t('assigned')}</span>
                      </>
                    ) : (
                      <>
                        <Users2 className="w-4 h-4" />
                        <span>{t('assignSelected', { count: selectedGroupIds.size })}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
