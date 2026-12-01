'use client'

import { useState } from 'react'
import type { CourseModule } from '@/lib/b2b/types/course'
import { Save, X, Loader2 } from 'lucide-react'
import { inputClass, labelClass, textareaClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { Modal, ModalBody } from '@/components/ui/Modal'

export function ModuleModal({
  mod,
  onSave,
  onClose,
}: {
  mod: Partial<CourseModule> | null
  onSave: (data: Partial<CourseModule>) => Promise<void>
  onClose: () => void
}) {
  const [form, setForm] = useState({ title: mod?.title ?? '', description: mod?.description ?? '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const handleSave = async () => {
    if (!form.title.trim()) return
    setSaving(true)
    setError(null)
    try {
      await onSave({ ...mod, ...form })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить модуль')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal>
      <ModalBody pad="full">
        <div className="flex items-center justify-between p-5 sm:p-6 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">
            {mod?.id ? 'Редактировать модуль' : 'Новый модуль'}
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
            <label className={labelClass}>Название модуля *</label>
            <input
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Описание</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              rows={3}
              className={textareaClass}
            />
          </div>
          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
              {error}
            </p>
          )}
        </div>
        <div className="flex gap-3 p-5 sm:p-6 border-t border-gray-100">
          <button onClick={onClose} className={buttonClass('secondary', true)}>
            Отмена
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !form.title.trim()}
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
