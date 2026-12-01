'use client'

import { useState } from 'react'
import { apiClient } from '@/lib/b2b/api'
import type { Lesson } from '@/lib/b2b/types/course'
import { Video, File, Save, X, Loader2 } from 'lucide-react'
import { inputClass, labelClass, selectClass, textareaClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { Modal, ModalBody } from '@/components/ui/Modal'
import { LessonType } from '@/components/b2b/video-courses/courseEditorModel'
import { FileUploadField } from '@/components/b2b/video-courses/FileUploadField'

export function LessonModal({
  moduleId,
  orgId,
  lesson,
  onSave,
  onClose,
}: {
  moduleId: string
  orgId: string
  lesson: Partial<Lesson> | null
  onSave: (modId: string, data: Partial<Lesson>) => Promise<void>
  onClose: () => void
}) {
  const [form, setForm] = useState<Partial<Lesson>>(
    lesson ?? { title: '', type: 'video' as LessonType }
  )
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const set =
    (k: keyof Lesson) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((p) => ({ ...p, [k]: e.target.value }))

  const handleUpload = async (file: File, kind: 'lesson-video' | 'lesson-pdf', maxMb: number) => {
    setUploadError(null)
    if (kind === 'lesson-video' && !file.type.startsWith('video/')) {
      setUploadError('Выберите видеофайл')
      return
    }
    if (kind === 'lesson-pdf' && file.type !== 'application/pdf') {
      setUploadError('Выберите PDF-файл')
      return
    }
    if (file.size > maxMb * 1024 * 1024) {
      setUploadError(`Файл слишком большой. Максимум ${maxMb} МБ`)
      return
    }
    setUploading(true)
    try {
      const res = await apiClient.uploadCourseMedia(orgId, file, kind)
      setForm((p) =>
        kind === 'lesson-video'
          ? { ...p, videoUrl: res.url }
          : { ...p, pdfUrl: res.url, pdfName: res.filename ?? file.name }
      )
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось загрузить файл')
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async () => {
    if (!form.title?.trim()) return
    setSaving(true)
    setSaveError(null)
    try {
      await onSave(moduleId, form)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Не удалось сохранить урок')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal size="lg">
      <ModalBody pad="full">
        <div className="flex items-center justify-between p-5 sm:p-6 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">
            {lesson?.id ? 'Редактировать урок' : 'Новый урок'}
          </h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-xl text-gray-400 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 sm:p-6 space-y-4">
          <div>
            <label className={labelClass}>Название *</label>
            <input value={form.title ?? ''} onChange={set('title')} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Тип урока</label>
            <select value={form.type ?? 'video'} onChange={set('type')} className={selectClass}>
              <option value="video">Видео</option>
              <option value="text">Текст</option>
              <option value="task">Задание</option>
              <option value="pdf">PDF</option>
            </select>
          </div>
          {form.type === 'video' && (
            <>
              <FileUploadField
                label="Видео"
                accept="video/*"
                hint="MP4, WebM — до 100 МБ"
                fileUrl={form.videoUrl}
                fileName={form.videoUrl ? form.videoUrl.split('/').pop() : null}
                uploading={uploading}
                error={uploadError}
                icon={Video}
                onUpload={(file) => handleUpload(file, 'lesson-video', 100)}
                onClear={() => setForm((p) => ({ ...p, videoUrl: '' }))}
              />
              <div>
                <label className={labelClass}>Длительность (мин)</label>
                <input
                  type="number"
                  min={0}
                  value={form.videoDurationMin ?? ''}
                  onChange={set('videoDurationMin')}
                  className={inputClass}
                />
              </div>
            </>
          )}
          {form.type === 'text' && (
            <div>
              <label className={labelClass}>Содержимое</label>
              <textarea
                value={form.body ?? ''}
                onChange={set('body')}
                rows={6}
                className={textareaClass}
              />
            </div>
          )}
          {form.type === 'task' && (
            <>
              <div>
                <label className={labelClass}>Описание задания</label>
                <textarea
                  value={form.taskDescription ?? ''}
                  onChange={set('taskDescription')}
                  rows={4}
                  className={textareaClass}
                />
              </div>
              <div>
                <label className={labelClass}>Пример выполнения</label>
                <textarea
                  value={form.taskExample ?? ''}
                  onChange={set('taskExample')}
                  rows={3}
                  className={textareaClass}
                />
              </div>
            </>
          )}
          {form.type === 'pdf' && (
            <FileUploadField
              label="PDF-файл"
              accept="application/pdf"
              hint="PDF — до 20 МБ"
              fileUrl={form.pdfUrl}
              fileName={form.pdfName}
              uploading={uploading}
              error={uploadError}
              icon={File}
              onUpload={(file) => handleUpload(file, 'lesson-pdf', 20)}
              onClear={() => setForm((p) => ({ ...p, pdfUrl: '', pdfName: '' }))}
            />
          )}
          {saveError && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
              {saveError}
            </p>
          )}
        </div>
        <div className="flex gap-3 p-5 sm:p-6 border-t border-gray-100">
          <button onClick={onClose} className={buttonClass('secondary', true)}>
            Отмена
          </button>
          <button
            onClick={handleSave}
            disabled={saving || uploading || !form.title?.trim()}
            className={buttonClass('primary', true)}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Сохранить
          </button>
        </div>
      </ModalBody>
    </Modal>
  )
}
