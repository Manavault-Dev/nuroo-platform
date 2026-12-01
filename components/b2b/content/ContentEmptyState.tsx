'use client'

import { BookOpen, CheckSquare } from 'lucide-react'
import { contentManagementStyles as s } from '../ContentManagement.styles'
import type { ContentCtx } from './useContentManagement'

export function ContentEmptyState({ ctx }: { ctx: ContentCtx }) {
  const {
    currentItems,
    handleCreate,
    hasTaskFilters,
    isTasksTab,
    setTaskCategoryFilter,
    setTaskDifficultyFilter,
    setTaskSearchQuery,
    t,
  } = ctx

  return (
    <>
      {/* Empty state */}
      {currentItems.length === 0 && (
        <div className={s.emptyCard}>
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            {isTasksTab ? (
              <CheckSquare className="w-8 h-8 text-gray-400" />
            ) : (
              <BookOpen className="w-8 h-8 text-gray-400" />
            )}
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            {isTasksTab && hasTaskFilters
              ? t('noMatchingTasks')
              : isTasksTab
                ? t('noTasksYet')
                : t('noRoadmapsYet')}
          </h3>
          <p className="text-gray-600 mb-6">
            {isTasksTab && hasTaskFilters
              ? t('noMatchingTasksHint')
              : isTasksTab
                ? t('noTasksHint')
                : t('noRoadmapsHint')}
          </p>
          {isTasksTab && hasTaskFilters ? (
            <button
              type="button"
              onClick={() => {
                setTaskSearchQuery('')
                setTaskCategoryFilter('')
                setTaskDifficultyFilter('')
              }}
              className={s.primaryButton}
            >
              {t('clearFilters')}
            </button>
          ) : (
            <button type="button" onClick={handleCreate} className={s.primaryButton}>
              {isTasksTab ? t('createTask') : t('createRoadmap')}
            </button>
          )}
        </div>
      )}
    </>
  )
}
