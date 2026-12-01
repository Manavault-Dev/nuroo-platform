'use client'

import { Plus } from 'lucide-react'
import { contentManagementStyles as s } from '../ContentManagement.styles'
import type { ContentCtx } from './useContentManagement'

export function ContentCreateButton({ ctx }: { ctx: ContentCtx }) {
  const { handleCreate, isTasksTab, t } = ctx

  return (
    <>
      {/* Create button */}
      <div className="mb-4 flex justify-stretch sm:justify-end">
        <button type="button" onClick={handleCreate} className={s.createButton}>
          <Plus className="w-4 h-4" />
          <span>{isTasksTab ? t('createTask') : t('createRoadmap')}</span>
        </button>
      </div>
    </>
  )
}
