'use client'

import { Select } from '@/components/ui/Select'
import { Plus, X, ChevronUp, ChevronDown } from 'lucide-react'
import { contentManagementStyles as s } from '../ContentManagement.styles'
import type { ContentCtx } from './useContentManagement'
import { OrgTaskForm, AIInstructionHelper } from './contentManagementHelpers'

export function ContentForm({ ctx }: { ctx: ContentCtx }) {
  const {
    activeTab,
    editingItem,
    formData,
    mediaFile,
    mode,
    setMediaFile,
    setTaskSelectValue,
    t,
    taskSelectValue,
    tasks,
    updateFormField,
  } = ctx

  const isTask = activeTab === 'tasks'
  const isRoadmap = activeTab === 'roadmaps'
  const showMediaUpload = isTask
  const difficultyOptions = [
    { value: '', label: t('selectDifficulty') },
    { value: 'easy', label: t('difficultyEasy') },
    { value: 'medium', label: t('difficultyMedium') },
    { value: 'hard', label: t('difficultyHard') },
  ]
  const selectedTaskIds = ((formData.taskIds as string[]) || []).filter(Boolean)
  const availableTasks = tasks
    .filter((task) => !selectedTaskIds.includes(task.id))
    .filter((task) => {
      const query = taskSelectValue.trim().toLowerCase()
      if (!query) return true
      return [task.title, task.description, task.category]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query))
    })

  if (isTask && mode === 'org') {
    return (
      <OrgTaskForm
        formData={formData}
        mediaFile={mediaFile}
        onFieldChange={updateFormField}
        onMediaFileChange={setMediaFile}
      />
    )
  }

  return (
    <div className={s.formStack}>
      {/* Roadmap name/description fields — tasks use the AI helper instead */}
      {isRoadmap && (
        <>
          <div>
            <label className={s.label}>{t('roadmapName')} *</label>
            <input
              type="text"
              value={(formData.name as string) || ''}
              onChange={(e) => updateFormField('name', e.target.value)}
              className={s.input}
              placeholder={t('enterRoadmapName')}
              required
            />
          </div>
          <div>
            <label className={s.label}>{t('roadmapDescription')}</label>
            <textarea
              value={(formData.description as string) || ''}
              onChange={(e) => updateFormField('description', e.target.value)}
              rows={3}
              className={s.input}
              placeholder={t('enterDescription')}
            />
          </div>
        </>
      )}

      {/* Task title + description — shown for all task modes */}
      {isTask && (
        <div className={s.formSection}>
          <div>
            <label className={s.label}>{t('taskTitle')} *</label>
            <input
              type="text"
              value={(formData.title as string) || ''}
              onChange={(e) => updateFormField('title', e.target.value)}
              className={s.input}
              placeholder={t('enterTaskTitle')}
              required
            />
          </div>
          <div>
            <label className={s.label}>{t('taskDescription')}</label>
            <textarea
              value={(formData.description as string) || ''}
              onChange={(e) => updateFormField('description', e.target.value)}
              rows={3}
              className={s.input}
              placeholder={t('enterDescription')}
            />
          </div>
        </div>
      )}

      {/* AI Instruction Helper — org task mode only, optional AI assist */}
      {isTask && mode === 'org' && (
        <div className="space-y-1">
          <p className={s.helperText}>{t('aiAssistOptional')}</p>
          <AIInstructionHelper
            context={{
              title: (formData.title as string) || undefined,
              category: (formData.category as string) || undefined,
              ageMin: (formData.ageRange as { min: number; max: number } | undefined)?.min,
              ageMax: (formData.ageRange as { min: number; max: number } | undefined)?.max,
            }}
            onApply={(result) => {
              if (result.title) updateFormField('title', result.title)
              if (result.description) updateFormField('description', result.description)
              if (result.instructions?.length) updateFormField('instructions', result.instructions)
              if (result.parentTip) updateFormField('parentTip', result.parentTip)
              if (result.expectedResult) updateFormField('expectedResult', result.expectedResult)
            }}
          />
        </div>
      )}

      {/* Instructions (steps) — org mode: editable list filled by AI or manually */}
      {isTask && mode === 'org' && (
        <div>
          <label className={s.labelSpaced}>
            {t('instructions')}
            {((formData.instructions as string[]) || []).length > 0 && (
              <span className="ml-2 text-xs font-normal text-gray-400">
                ({((formData.instructions as string[]) || []).length})
              </span>
            )}
          </label>
          <div className="space-y-2">
            {(((formData.instructions as string[]) || []).length > 0
              ? (formData.instructions as string[])
              : ['']
            ).map((step: string, i: number) => (
              <div key={i} className="flex gap-2 items-start">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 text-primary-700 text-xs font-bold flex items-center justify-center mt-2">
                  {i + 1}
                </span>
                <input
                  type="text"
                  value={step}
                  onChange={(e) => {
                    const steps = [...((formData.instructions as string[]) || [])]
                    if (steps.length === 0) steps.push('')
                    steps[i] = e.target.value
                    updateFormField('instructions', steps)
                  }}
                  className={s.subtleInput}
                  placeholder={t('instructionStepPlaceholder', { num: i + 1 })}
                />
                <button
                  type="button"
                  onClick={() => {
                    const steps = ((formData.instructions as string[]) || []).filter(
                      (_: string, idx: number) => idx !== i
                    )
                    updateFormField('instructions', steps)
                  }}
                  className="mt-2 p-1 text-gray-300 hover:text-red-400 transition-colors"
                  title={t('remove')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              const steps = [...((formData.instructions as string[]) || []), '']
              updateFormField('instructions', steps)
            }}
            className="mt-2 text-xs text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('addStep')}
          </button>
        </div>
      )}

      {/* Parent tip — org mode */}
      {isTask && mode === 'org' && (
        <div>
          <label className={s.label}>{t('parentTip')}</label>
          <textarea
            value={(formData.parentTip as string) || ''}
            onChange={(e) => updateFormField('parentTip', e.target.value)}
            rows={2}
            className={s.amberTextarea}
            placeholder={t('parentTipPlaceholder')}
          />
        </div>
      )}

      {/* Expected result — org mode */}
      {isTask && mode === 'org' && (
        <div>
          <label className={s.label}>{t('expectedResult')}</label>
          <textarea
            value={(formData.expectedResult as string) || ''}
            onChange={(e) => updateFormField('expectedResult', e.target.value)}
            rows={2}
            className={s.greenTextarea}
            placeholder={t('expectedResultPlaceholder')}
          />
        </div>
      )}

      <div>
        <label className={s.label}>{t('category')}</label>
        <input
          type="text"
          value={(formData.category as string) || ''}
          onChange={(e) => updateFormField('category', e.target.value)}
          className={s.input}
          placeholder={t('enterCategory')}
        />
      </div>
      {isTask && (
        <>
          <div>
            <label className={s.label}>{t('difficulty')}</label>
            <Select
              value={(formData.difficulty as string) || ''}
              onChange={(value) => updateFormField('difficulty', value || undefined)}
              options={difficultyOptions}
              placeholder={t('selectDifficulty')}
              buttonClassName="border-gray-300"
            />
          </div>
          <div>
            <label className={s.label}>{t('estimatedDuration')}</label>
            <input
              type="number"
              value={(formData.estimatedDuration as number) || ''}
              onChange={(e) =>
                updateFormField('estimatedDuration', parseInt(e.target.value) || undefined)
              }
              className={s.input}
              placeholder={t('enterDuration')}
            />
          </div>
          <div>
            <label className={s.label}>{t('videoUrl')}</label>
            <input
              type="url"
              value={(formData.videoUrl as string) || ''}
              onChange={(e) => updateFormField('videoUrl', e.target.value)}
              className={s.input}
              placeholder="https://..."
            />
          </div>
          <div>
            <label className={s.label}>{t('imageUrl')}</label>
            <input
              type="url"
              value={(formData.imageUrl as string) || ''}
              onChange={(e) => updateFormField('imageUrl', e.target.value)}
              className={s.input}
              placeholder="https://..."
            />
          </div>
          {mode === 'global' && (
            <>
              <div>
                <label className={s.label}>{t('materials')}</label>
                <textarea
                  value={(formData.materials as string[])?.join('\n') || ''}
                  onChange={(e) => {
                    const materials = e.target.value
                      .split('\n')
                      .map((m) => m.trim())
                      .filter((m) => m.length > 0)
                    updateFormField('materials', materials.length > 0 ? materials : undefined)
                  }}
                  rows={3}
                  className={s.input}
                  placeholder={t('materialsPlaceholder')}
                />
              </div>
              <div>
                <label className={s.label}>{t('instructions')}</label>
                <textarea
                  value={(formData.instructions as string[])?.join('\n') || ''}
                  onChange={(e) => {
                    const instructions = e.target.value
                      .split('\n')
                      .map((i) => i.trim())
                      .filter((i) => i.length > 0)
                    updateFormField(
                      'instructions',
                      instructions.length > 0 ? instructions : undefined
                    )
                  }}
                  rows={4}
                  className={s.input}
                  placeholder={t('instructionsPlaceholder')}
                />
              </div>
            </>
          )}
        </>
      )}
      {isRoadmap && (
        <div className={s.formStack}>
          <div>
            <label className={s.labelSpaced}>{t('tasksInRoadmap')}</label>
            <div className="border border-gray-300 rounded-lg p-4 min-h-[200px] max-h-[400px] overflow-y-auto bg-gray-50">
              {selectedTaskIds.length > 0 ? (
                <div className="space-y-2">
                  {selectedTaskIds.map((taskId: string, index: number) => {
                    const task = tasks.find((t) => t.id === taskId)
                    return (
                      <div
                        key={taskId}
                        className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-200 shadow-sm"
                      >
                        <div className="flex items-center space-x-3 flex-1">
                          <span className="text-sm font-medium text-gray-500 w-8">
                            {index + 1}.
                          </span>
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-900">
                              {task?.title || t('unknownTask')}
                            </p>
                            {task?.description && (
                              <p className="text-xs text-gray-500 mt-1 line-clamp-1">
                                {task.description}
                              </p>
                            )}
                            <div className="mt-2 flex flex-wrap gap-2">
                              {task?.category && (
                                <span className={s.metadataBadge}>{task.category}</span>
                              )}
                              {task?.difficulty && (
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
                        </div>
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={() => {
                              const ids = [...selectedTaskIds]
                              if (index > 0) {
                                ;[ids[index], ids[index - 1]] = [ids[index - 1], ids[index]]
                                updateFormField('taskIds', ids)
                              }
                            }}
                            disabled={index === 0}
                            className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed"
                            title={t('moveUp')}
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ids = [...((formData.taskIds as string[]) || [])]
                              if (index < ids.length - 1) {
                                ;[ids[index], ids[index + 1]] = [ids[index + 1], ids[index]]
                                updateFormField('taskIds', ids)
                              }
                            }}
                            disabled={index === selectedTaskIds.length - 1}
                            className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed"
                            title={t('moveDown')}
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ids = ((formData.taskIds as string[]) || []).filter(
                                (id: string) => id !== taskId
                              )
                              updateFormField('taskIds', ids)
                            }}
                            className="p-1 text-red-400 hover:text-red-600"
                            title={t('remove')}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-gray-500 text-center py-8">{t('noTasksAdded')}</p>
              )}
            </div>
          </div>
          <div>
            <label className={s.labelSpaced}>{t('addTaskToRoadmap')}</label>
            <input
              type="search"
              value={taskSelectValue}
              onChange={(e) => setTaskSelectValue(e.target.value)}
              className={s.input}
              placeholder={t('searchTasksToAdd')}
            />
            {tasks.length === 0 && (
              <p className="mt-2 text-xs text-gray-500">{t('noTasksAvailable')}</p>
            )}
            {tasks.length > 0 && availableTasks.length === 0 && (
              <p className="mt-2 text-xs text-gray-500">{t('noMatchingTasks')}</p>
            )}
            {availableTasks.length > 0 && (
              <div className="mt-3 grid max-h-[360px] grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 p-2 sm:grid-cols-2">
                {availableTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      updateFormField('taskIds', [...selectedTaskIds, task.id])
                      setTaskSelectValue('')
                    }}
                    className="min-w-0 rounded-lg border border-gray-200 bg-white p-3 text-left transition-colors hover:border-primary-200 hover:bg-primary-50"
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-sm font-medium leading-5 text-gray-900">
                          {task.title || t('untitledTask')}
                        </p>
                        {task.description && (
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-gray-500">
                            {task.description}
                          </p>
                        )}
                      </div>
                      <Plus className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary-600" />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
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
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {showMediaUpload && (
        <div>
          <label className={s.label}>
            {t('uploadMediaFile')} {!editingItem && '*'}
          </label>
          <input
            type="file"
            accept="video/*,image/*"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) {
                setMediaFile(file)
                if (!formData.title) updateFormField('title', file.name.replace(/\.[^/.]+$/, ''))
              }
            }}
            className={s.input}
          />
          {mediaFile && (
            <div className="mt-2 flex items-center justify-between">
              <p className="text-sm text-gray-600">
                {mediaFile.name} ({(mediaFile.size / 1024 / 1024).toFixed(2)} MB)
              </p>
              <button
                type="button"
                onClick={() => setMediaFile(null)}
                className="text-red-600 hover:text-red-700 text-sm"
              >
                {t('remove')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
