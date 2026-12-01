'use client'

import { Trash2, Edit2 } from 'lucide-react'
import { contentManagementStyles as s } from '../ContentManagement.styles'
import type { ContentCtx } from './useContentManagement'
import { ITEMS_PAGE_SIZE } from './contentManagementHelpers'

export function ContentGrid({ ctx }: { ctx: ContentCtx }) {
  const {
    activeTab,
    currentItems,
    handleDelete,
    handleEdit,
    hasMoreItems,
    setVisibleItemCount,
    showSplitPanel,
    t,
    visibleItems,
  } = ctx

  return (
    <>
      {/* ── GRID layout: global mode or roadmaps tab ── */}
      {!showSplitPanel && currentItems.length > 0 && (
        <>
          <div className={s.gridCards}>
            {visibleItems.map((item) => (
              <div key={item.id} className={s.gridCard}>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex-1 min-w-0">
                    <h3
                      className="text-lg font-semibold text-gray-900 mb-1 truncate"
                      title={item.title || item.name || undefined}
                    >
                      {item.title || item.name || t('untitled')}
                    </h3>
                    {item.description && (
                      <p
                        className="text-sm text-gray-600 line-clamp-3 break-words mt-0.5"
                        title={item.description}
                      >
                        {item.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center space-x-2 ml-4">
                    <button
                      type="button"
                      onClick={() => handleEdit(item)}
                      className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
                      title={t('edit')}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(activeTab, item.id)}
                      className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                      title={t('delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="space-y-2 text-xs text-gray-500">
                  {item.category && (
                    <div>
                      <span className="font-medium">{t('category')}:</span> {item.category}
                    </div>
                  )}
                  {item.ageRange && (
                    <div>
                      <span className="font-medium">{t('ageRange')}:</span> {item.ageRange.min}-
                      {item.ageRange.max} {t('years')}
                    </div>
                  )}
                  {item.difficulty && (
                    <div>
                      <span className="font-medium">{t('difficulty')}:</span>{' '}
                      <span className="capitalize">
                        {t(
                          item.difficulty === 'easy'
                            ? 'difficultyEasy'
                            : item.difficulty === 'medium'
                              ? 'difficultyMedium'
                              : 'difficultyHard'
                        )}
                      </span>
                    </div>
                  )}
                  {item.taskIds && item.taskIds.length > 0 && (
                    <div className="text-sm text-gray-600">
                      <span className="font-medium">{t('tasks')}:</span>{' '}
                      {t('tasksCount', { count: item.taskIds.length })}
                    </div>
                  )}
                  {item.createdAt && (
                    <div className="pt-2 border-t border-gray-100">
                      <span className="font-medium">{t('createdLabel')}:</span>{' '}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          {hasMoreItems && (
            <div className="mt-6 flex flex-col items-center gap-2">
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
        </>
      )}
    </>
  )
}
