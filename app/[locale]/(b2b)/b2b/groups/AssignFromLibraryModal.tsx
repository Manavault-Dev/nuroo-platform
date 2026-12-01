'use client'

import { pluralChildren } from './utils'
import { Modal, ModalBody } from '@/components/ui/Modal'
import { X, Loader2, Check, Send, BookOpen } from 'lucide-react'
import { inputClass, labelClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import type { GroupsCtx } from './useGroupsPage'
import { OrgTaskForm } from './groupsHelpers'

export function AssignFromLibraryModal({ ctx }: { ctx: GroupsCtx }) {
  const {
    assignDueDate,
    assignmentMode,
    canSubmitAssignment,
    contentRoadmapLibrary,
    contentTaskLibrary,
    creatingAssignment,
    handleAssignFromLibrary,
    hasSelection,
    libraryEmpty,
    loadingLibrary,
    newTaskFormData,
    newTaskMediaFile,
    newTaskUploadProgress,
    selectedContentIds,
    selectedGroup,
    selectedRoadmapIds,
    setAssignDueDate,
    setAssignmentMode,
    setNewTaskFormData,
    setNewTaskMediaFile,
    setNewTaskUploadProgress,
    setSelectedContentIds,
    setSelectedRoadmapIds,
    setShowAssignmentModal,
    showAssignmentModal,
    t,
    toggleContentId,
    toggleRoadmapId,
    totalChildren,
    totalTasksToAssign,
  } = ctx

  return (
    <>
      {/* ── Assign from Library Modal ─────────────────────────────────────── */}
      {showAssignmentModal && selectedGroup && (
        <Modal
          onClose={() => {
            setShowAssignmentModal(false)
            setAssignmentMode('library')
            setSelectedContentIds(new Set())
            setSelectedRoadmapIds(new Set())
            setAssignDueDate('')
            setNewTaskFormData({})
            setNewTaskMediaFile(null)
            setNewTaskUploadProgress(0)
          }}
          size="lg"
          layer="z-[70]"
        >
          <ModalBody pad="full">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: selectedGroup.color }}
                />
                <h2 className="text-lg font-bold text-gray-900">{t('assignTitle')}</h2>
              </div>
              <button
                onClick={() => {
                  setShowAssignmentModal(false)
                  setAssignmentMode('library')
                  setNewTaskFormData({})
                  setNewTaskMediaFile(null)
                  setNewTaskUploadProgress(0)
                }}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-2 mt-1.5 mb-4">
              <span className="text-xs font-medium bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full">
                {selectedGroup.name}
              </span>
              <span className="text-xs text-gray-400">{pluralChildren(totalChildren, t)}</span>
            </div>

            <form onSubmit={handleAssignFromLibrary} className="flex flex-col gap-4">
              <div className="grid grid-cols-2 rounded-xl bg-gray-100 p-1">
                {[
                  { key: 'library' as const, label: t('assignModeLibrary') },
                  { key: 'new' as const, label: t('assignModeNew') },
                ].map((mode) => (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => setAssignmentMode(mode.key)}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                      assignmentMode === mode.key
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {assignmentMode === 'new' ? (
                <OrgTaskForm
                  formData={newTaskFormData}
                  mediaFile={newTaskMediaFile}
                  onFieldChange={(field, value) =>
                    setNewTaskFormData((prev) => ({ ...prev, [field]: value }))
                  }
                  onMediaFileChange={setNewTaskMediaFile}
                />
              ) : loadingLibrary ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
                </div>
              ) : libraryEmpty ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <BookOpen className="w-8 h-8 text-gray-300" />
                  <p className="text-sm text-gray-500">{t('libraryEmpty')}</p>
                  <p className="text-xs text-gray-400">{t('libraryEmptyHint')}</p>
                </div>
              ) : (
                <>
                  {/* Assignments */}
                  {contentTaskLibrary.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('tasksLabel')}
                      </label>
                      <div className="max-h-44 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100">
                        {contentTaskLibrary.map((task) => {
                          const selected = selectedContentIds.has(task.id)
                          return (
                            <label
                              key={task.id}
                              className={`flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors ${selected ? 'bg-primary-50' : ''}`}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleContentId(task.id)}
                                className="mt-0.5 w-4 h-4 rounded text-primary-600 border-gray-300 focus:ring-primary-500 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-gray-900 truncate">
                                  {task.title}
                                </p>
                                {task.description && (
                                  <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">
                                    {task.description}
                                  </p>
                                )}
                              </div>
                              {selected && (
                                <Check className="w-4 h-4 text-primary-500 shrink-0 mt-0.5" />
                              )}
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Programs */}
                  {contentRoadmapLibrary.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        {t('programsLabel')}
                      </label>
                      <div className="max-h-44 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100">
                        {contentRoadmapLibrary.map((roadmap) => {
                          const selected = selectedRoadmapIds.has(roadmap.id)
                          const taskCount = roadmap.taskIds?.length ?? 0
                          const disabled = taskCount === 0
                          return (
                            <label
                              key={roadmap.id}
                              className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                                disabled
                                  ? 'cursor-not-allowed opacity-60'
                                  : `cursor-pointer hover:bg-gray-50 ${selected ? 'bg-primary-50' : ''}`
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                disabled={disabled}
                                onChange={() => {
                                  if (!disabled) toggleRoadmapId(roadmap.id)
                                }}
                                className="mt-0.5 w-4 h-4 rounded text-primary-600 border-gray-300 focus:ring-primary-500 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-gray-900 truncate">
                                  {roadmap.name}
                                </p>
                                {roadmap.description && (
                                  <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">
                                    {roadmap.description}
                                  </p>
                                )}
                                <p className="text-xs text-gray-400 mt-0.5">
                                  {taskCount > 0
                                    ? t('tasksInProgram', { count: taskCount })
                                    : t('programEmpty')}
                                </p>
                              </div>
                              {selected && (
                                <Check className="w-4 h-4 text-primary-500 shrink-0 mt-0.5" />
                              )}
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {hasSelection && (
                    <p className="text-xs text-primary-600 font-medium">
                      {t('toAssign', { count: totalTasksToAssign })}
                    </p>
                  )}
                </>
              )}

              {(assignmentMode === 'new' || !libraryEmpty) && (
                <>
                  <div>
                    <label className={labelClass}>
                      {t('dueDateLabel')}{' '}
                      <span className="text-gray-400 font-normal text-xs">
                        {t('dueDateOptional')}
                      </span>
                    </label>
                    <input
                      type="date"
                      value={assignDueDate}
                      onChange={(e) => setAssignDueDate(e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                      className={inputClass}
                    />
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAssignmentModal(false)
                        setAssignmentMode('library')
                        setNewTaskFormData({})
                        setNewTaskMediaFile(null)
                        setNewTaskUploadProgress(0)
                      }}
                      className={buttonClass('soft', true)}
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={!canSubmitAssignment}
                      className={buttonClass('primary', true)}
                    >
                      {creatingAssignment ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      {assignmentMode === 'new' && newTaskMediaFile && newTaskUploadProgress > 0
                        ? t('uploading', { progress: newTaskUploadProgress })
                        : assignmentMode === 'new'
                          ? t('createAndAssignToGroup')
                          : t('assignToGroup')}
                    </button>
                  </div>
                </>
              )}
            </form>
          </ModalBody>
        </Modal>
      )}
    </>
  )
}
