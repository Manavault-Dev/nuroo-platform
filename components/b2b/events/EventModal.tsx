'use client'

import { useRef } from 'react'
import { Select } from '@/components/ui/Select'
import { DateTimePicker } from '@/components/ui/DateTimePicker'
import { Loader2, X, ImagePlus, Info } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { hasEventEnded } from '@/lib/b2b/eventVisibility'
import {
  EMPTY_FORM,
  FORMAT_OPTIONS,
  OrgEvent,
  STATUS_OPTIONS,
  compressImage,
} from '@/components/b2b/events/eventsModel'

export function EventModal({
  form,
  editing,
  saving,
  error,
  onChange,
  onSave,
  onClose,
}: {
  form: typeof EMPTY_FORM
  editing: OrgEvent | null
  saving: boolean
  error?: string
  onChange: (patch: Partial<typeof EMPTY_FORM>) => void
  onSave: () => void
  onClose: () => void
}) {
  const coverInputRef = useRef<HTMLInputElement>(null)

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const dataUrl = await compressImage(file)
    onChange({ coverUrl: dataUrl })
    if (coverInputRef.current) coverInputRef.current.value = ''
  }

  const field = (label: string, node: React.ReactNode) => (
    <div>
      <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">
        {label}
      </label>
      {node}
    </div>
  )
  const input = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input
      {...props}
      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-400"
    />
  )

  return (
    <Modal size="xl" layer="z-[100]">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 dark:border-gray-800 shrink-0">
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">
            {editing ? 'Редактировать мероприятие' : 'Новое мероприятие'}
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">Заполните основные данные о мероприятии</p>
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="overflow-y-auto px-6 py-5 space-y-5 flex-1">
        {/* Cover preview / upload */}
        <div
          className="relative h-32 rounded-xl overflow-hidden bg-gradient-to-br from-violet-500 to-purple-700 cursor-pointer group"
          onClick={() => !form.coverUrl && coverInputRef.current?.click()}
        >
          {form.coverUrl && (
            <img
              src={form.coverUrl}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center gap-1 transition-opacity ${form.coverUrl ? 'opacity-0 group-hover:opacity-100 bg-black/40' : 'opacity-100'}`}
          >
            <ImagePlus className="w-6 h-6 text-white" />
            <span className="text-xs font-semibold text-white">
              {form.coverUrl ? 'Изменить обложку' : 'Загрузить обложку'}
            </span>
          </div>
          {form.coverUrl && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onChange({ coverUrl: '' })
              }}
              className="absolute top-2 right-2 p-1 rounded-full bg-black/50 hover:bg-black/70 text-white transition-colors z-10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex gap-2 -mt-2">
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            className="text-xs text-primary-600 dark:text-primary-400 font-medium hover:underline"
          >
            {form.coverUrl ? 'Заменить файл' : 'Выбрать файл'}
          </button>
          <span className="text-gray-300 dark:text-gray-700">·</span>
          <input
            placeholder="или вставьте URL…"
            value={form.coverUrl.startsWith('data:') ? '' : form.coverUrl}
            onChange={(e) => onChange({ coverUrl: e.target.value })}
            className="flex-1 text-xs px-0 py-0 bg-transparent border-0 text-gray-500 dark:text-gray-400 placeholder-gray-400 focus:outline-none"
          />
        </div>
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleCoverFile}
        />

        <div className="border-t border-gray-100 dark:border-gray-800" />

        {/* Title */}
        {field(
          'Название',
          input({
            placeholder: 'Мастер-класс по акварели',
            value: form.title,
            onChange: (e) => onChange({ title: e.target.value }),
          })
        )}

        {/* Description */}
        {field(
          'Описание',
          <textarea
            value={form.description}
            onChange={(e) => onChange({ description: e.target.value })}
            rows={3}
            placeholder="Расскажите о программе, для кого подходит, что возьмите с собой…"
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
          />
        )}

        {/* Dates */}
        <div className="grid grid-cols-2 gap-3">
          {field(
            'Начало',
            <DateTimePicker
              value={form.date}
              onChange={(v) => onChange({ date: v })}
              placeholder="Дата и время"
            />
          )}
          {field(
            'Конец',
            <DateTimePicker
              value={form.endDate}
              onChange={(v) => onChange({ endDate: v })}
              placeholder="Необязательно"
            />
          )}
        </div>

        {hasEventEnded(form.date, form.endDate) && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-medium leading-snug text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Это мероприятие уже закончилось: родители не увидят его в приложении и на сайте.
            Выберите будущую дату (без времени окончания оно показывается ещё 3 часа после начала).
          </p>
        )}

        {/* Location + Format */}
        <div className="grid grid-cols-2 gap-3">
          {field(
            'Место проведения',
            input({
              placeholder: 'Адрес или платформа',
              value: form.location,
              onChange: (e) => onChange({ location: e.target.value }),
            })
          )}
          {field(
            'Формат',
            <Select
              value={form.format}
              options={FORMAT_OPTIONS}
              onChange={(v) => onChange({ format: v as OrgEvent['format'] })}
            />
          )}
        </div>

        {/* City + Price + Spots */}
        <div className="grid grid-cols-3 gap-3">
          {field(
            'Город',
            input({
              placeholder: 'Бишкек',
              value: form.city,
              onChange: (e) => onChange({ city: e.target.value }),
            })
          )}
          {field(
            'Цена (KGS)',
            input({
              type: 'number',
              min: 0,
              placeholder: '0',
              value: form.price,
              onChange: (e) => onChange({ price: Number(e.target.value) }),
            })
          )}
          {field(
            'Мест',
            input({
              type: 'number',
              min: 0,
              placeholder: '∞',
              value: form.spotsTotal,
              onChange: (e) => onChange({ spotsTotal: Number(e.target.value) }),
            })
          )}
        </div>

        {/* Status */}
        <div className="grid grid-cols-2 gap-3 items-end">
          <div>
            {field(
              'Статус публикации',
              <Select
                value={form.status}
                options={STATUS_OPTIONS}
                onChange={(v) => onChange({ status: v as OrgEvent['status'] })}
              />
            )}
          </div>
          {form.price === 0 && (
            <div className="flex items-center gap-2 h-[42px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                ✓ Бесплатное мероприятие
              </span>
            </div>
          )}
        </div>

        {error && (
          <div className="px-3 py-2.5 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-400">
            {error}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center gap-3 px-6 py-4 border-t border-gray-100 dark:border-gray-800 shrink-0 bg-gray-50 dark:bg-gray-900/50 rounded-b-2xl">
        <button
          onClick={onClose}
          className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-800 transition-colors"
        >
          Отмена
        </button>
        <button
          onClick={onSave}
          disabled={saving || !form.title || !form.date || !form.location}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-all"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {saving ? 'Сохраняем…' : editing ? 'Сохранить изменения' : 'Создать мероприятие'}
        </button>
      </div>
    </Modal>
  )
}
