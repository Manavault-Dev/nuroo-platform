'use client'

import { ContentForm } from './ContentForm'
import { Loader2, X } from 'lucide-react'
import { contentManagementStyles as s } from '../ContentManagement.styles'
import type { ContentCtx } from './useContentManagement'

export function ContentFormModal({ ctx }: { ctx: ContentCtx }) {
  const {
    activeTab,
    editingItem,
    handleCloseModal,
    handleSave,
    isModalOpen,
    isTasksTab,
    mediaFile,
    saving,
    t,
    uploadProgress,
  } = ctx

  return (
    <>
      {/* Modal */}
      {isModalOpen && (
        <div className={s.modalBackdrop}>
          <div className={s.modalPanel}>
            <div className={s.modalHeader}>
              <h2 className="text-xl font-bold text-gray-900">
                {editingItem
                  ? isTasksTab
                    ? t('editTask')
                    : t('editRoadmap')
                  : isTasksTab
                    ? t('createTask')
                    : t('createRoadmap')}
              </h2>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <ContentForm ctx={ctx} />
            </div>
            <div className={s.modalFooter}>
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                disabled={saving}
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {saving
                    ? activeTab === 'tasks' && mediaFile
                      ? t('uploading', { progress: uploadProgress })
                      : t('saving')
                    : editingItem
                      ? t('save')
                      : t('create')}
                </span>
              </button>
              {activeTab === 'tasks' && mediaFile && uploadProgress > 0 && uploadProgress < 100 && (
                <div className="mt-2 w-full">
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {t('uploadingVideo', { progress: uploadProgress })}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
