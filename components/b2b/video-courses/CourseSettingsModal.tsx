'use client'

import { useState } from 'react'
import { Save, X, Loader2 } from 'lucide-react'
import { inputClass, labelClass, selectClass, textareaClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { Modal, ModalBody } from '@/components/ui/Modal'
import {
  CATEGORIES,
  DIFFICULTY,
  FullCourse,
} from '@/components/b2b/video-courses/courseEditorModel'

export function CourseSettingsModal({
  course,
  onSave,
  onClose,
}: {
  course: FullCourse
  onSave: (data: Record<string, unknown>) => Promise<void>
  onClose: () => void
}) {
  const [form, setForm] = useState({
    title: course.title,
    description: course.description,
    category: course.category ?? '',
    difficulty: (course.difficulty ?? 'BEGINNER') as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED',
    ageRange: course.ageRange ?? '',
    targetAudience: course.targetAudience ?? '',
    tags: (course.tags ?? []).join(', '),
    accessPolicy: (course.accessPolicy === 'PAID' ? 'PAID' : 'FREE') as 'FREE' | 'PAID',
    price: course.price ?? 0,
    currency: course.currency ?? 'KGS',
    visibility: (course.visibility === 'PUBLIC' ? 'PUBLIC' : 'PRIVATE') as 'PRIVATE' | 'PUBLIC',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set =
    (key: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const handleSave = async () => {
    if (!form.title.trim()) {
      setError('Введите название курса')
      return
    }
    if (!form.description.trim()) {
      setError('Введите описание')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave({
        ...form,
        price: Number(form.price),
        tags: form.tags
          ? form.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : [],
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить изменения')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal size="lg">
      <ModalBody pad="full">
        <div className="flex items-center justify-between p-5 sm:p-6 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">Параметры курса</h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-xl text-gray-400 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 sm:p-6 space-y-4">
          <div>
            <label className={labelClass}>Название курса *</label>
            <input value={form.title} onChange={set('title')} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Описание *</label>
            <textarea
              value={form.description}
              onChange={set('description')}
              rows={4}
              className={textareaClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Категория</label>
              <select value={form.category} onChange={set('category')} className={selectClass}>
                <option value="">Выберите...</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Уровень</label>
              <select value={form.difficulty} onChange={set('difficulty')} className={selectClass}>
                {DIFFICULTY.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Возраст</label>
              <input
                value={form.ageRange}
                onChange={set('ageRange')}
                placeholder="3–7 лет"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Для кого</label>
              <input
                value={form.targetAudience}
                onChange={set('targetAudience')}
                placeholder="Родители, дети с ЗРР"
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Теги (через запятую)</label>
            <input
              value={form.tags}
              onChange={set('tags')}
              placeholder="логопедия, речь, развитие"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Тип доступа</label>
              <select
                value={form.accessPolicy}
                onChange={set('accessPolicy')}
                className={selectClass}
              >
                <option value="FREE">Бесплатно</option>
                <option value="PAID">Платно</option>
              </select>
            </div>
            {form.accessPolicy === 'PAID' && (
              <div>
                <label className={labelClass}>Цена (сом)</label>
                <input
                  type="number"
                  min={0}
                  value={form.price}
                  onChange={set('price')}
                  className={inputClass}
                />
              </div>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Видимость</label>
            <div className="flex gap-3">
              {[
                {
                  value: 'PRIVATE',
                  label: 'Только организация',
                  desc: 'Только клиенты вашей орг.',
                },
                { value: 'PUBLIC', label: 'Маркетплейс', desc: 'Виден всем в Nuroo' },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className={`flex-1 border rounded-lg p-3 cursor-pointer transition-colors ${form.visibility === opt.value ? 'border-primary-400 bg-primary-50' : 'border-gray-200 hover:border-gray-300'}`}
                >
                  <input
                    type="radio"
                    name="visibility"
                    value={opt.value}
                    checked={form.visibility === opt.value}
                    onChange={set('visibility')}
                    className="sr-only"
                  />
                  <div className="font-medium text-sm text-gray-800">{opt.label}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{opt.desc}</div>
                </label>
              ))}
            </div>
          </div>
          {error && <p className="text-red-500 text-sm bg-red-50 rounded-lg px-3 py-2">{error}</p>}
        </div>
        <div className="flex gap-3 p-5 sm:p-6 border-t border-gray-100">
          <button onClick={onClose} className={buttonClass('secondary', true)}>
            Отмена
          </button>
          <button onClick={handleSave} disabled={saving} className={buttonClass('primary', true)}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Сохранить
          </button>
        </div>
      </ModalBody>
    </Modal>
  )
}
