'use client'

import { Select } from '@/components/ui/Select'
import { Search } from 'lucide-react'
import { contentManagementStyles as s } from './ContentManagement.styles'
import { ContentHeader } from './content/ContentHeader'
import { ContentTabs } from './content/ContentTabs'
import { ContentCreateButton } from './content/ContentCreateButton'
import { ContentEmptyState } from './content/ContentEmptyState'
import { TaskSplitPanel } from './content/TaskSplitPanel'
import { ContentGrid } from './content/ContentGrid'
import { TaskPreviewDialog } from './content/TaskPreviewDialog'
import { ContentFormModal } from './content/ContentFormModal'
import { useContentManagement } from './content/useContentManagement'
import { ContentManagementProps } from './content/contentManagementHelpers'

export function ContentManagement(props: ContentManagementProps) {
  const ctx = useContentManagement(props)
  const {
    t,
    loading,
    taskSearchQuery,
    setTaskSearchQuery,
    taskCategoryFilter,
    setTaskCategoryFilter,
    taskDifficultyFilter,
    setTaskDifficultyFilter,
    tasks,
    taskCategoryFilterOptions,
    taskDifficultyFilterOptions,
    filteredTasks,
    hasTaskFilters,
    isTasksTab,
  } = ctx

  if (loading) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4" />
          <div className="h-64 bg-gray-200 rounded" />
        </div>
      </div>
    )
  }

  return (
    <div className={s.page}>
      <ContentHeader ctx={ctx} />

      <ContentTabs ctx={ctx} />

      <ContentCreateButton ctx={ctx} />

      {isTasksTab && tasks.length > 0 && (
        <div className={s.filterPanel}>
          <div className={s.filterGrid}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={taskSearchQuery}
                onChange={(e) => setTaskSearchQuery(e.target.value)}
                className={s.searchInput}
                placeholder={t('searchTasks')}
              />
            </div>
            <Select
              value={taskCategoryFilter}
              onChange={setTaskCategoryFilter}
              options={taskCategoryFilterOptions}
              placeholder={t('allCategories')}
            />
            <Select
              value={taskDifficultyFilter}
              onChange={setTaskDifficultyFilter}
              options={taskDifficultyFilterOptions}
              placeholder={t('allDifficulties')}
            />
            {hasTaskFilters && (
              <button
                type="button"
                onClick={() => {
                  setTaskSearchQuery('')
                  setTaskCategoryFilter('')
                  setTaskDifficultyFilter('')
                }}
                className={s.clearButton}
              >
                {t('clearFilters')}
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {t('filteredTasksCount', { count: filteredTasks.length, total: tasks.length })}
          </p>
        </div>
      )}

      <ContentEmptyState ctx={ctx} />

      <TaskSplitPanel ctx={ctx} />

      <ContentGrid ctx={ctx} />

      <TaskPreviewDialog ctx={ctx} />

      <ContentFormModal ctx={ctx} />
    </div>
  )
}
