'use client'

import { BookOpen } from 'lucide-react'
import { IconBadge } from '@/components/ui/soft'
import { inputClass, selectClass, textareaClass } from '@/components/ui/Field'
import type { NewCohortCtx } from './useNewCohortPage'

export function CohortBasicInfoCard({ ctx }: { ctx: NewCohortCtx }) {
  const { branches, form, set } = ctx

  return (
    <>
      {/* Basic info */}
      <div className="bg-white border border-gray-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <h2 className="flex items-center gap-3 text-base font-bold text-gray-900">
          <IconBadge icon={BookOpen} tone="sky" size="sm" />
          Основная информация
        </h2>

        <div>
          <label className="text-sm font-semibold text-gray-700 mb-1.5 block">
            Название группы *
          </label>
          <input
            type="text"
            required
            value={form.title}
            onChange={set('title')}
            placeholder="Логопедия — группа A, осень 2025"
            className={inputClass}
          />
        </div>

        <div>
          <label className="text-sm font-semibold text-gray-700 mb-1.5 block">Описание</label>
          <textarea
            rows={3}
            value={form.description}
            onChange={set('description')}
            placeholder="Краткое описание для родителей..."
            className={textareaClass}
          />
        </div>

        {branches.length > 0 && (
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">Филиал</label>
            <select value={form.branchId} onChange={set('branchId')} className={selectClass}>
              <option value="">Без привязки к филиалу</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">Категория</label>
            <input
              type="text"
              value={form.category}
              onChange={set('category')}
              placeholder="Логопедия, АВА, ..."
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">Формат</label>
            <select value={form.format} onChange={set('format')} className={selectClass}>
              <option value="offline">Офлайн</option>
              <option value="online">Онлайн</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">Для кого</label>
            <select
              value={form.targetAudience}
              onChange={set('targetAudience')}
              className={selectClass}
            >
              <option value="children">Дети</option>
              <option value="parents">Родители</option>
              <option value="specialists">Специалисты</option>
              <option value="all">Все</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">Возраст от</label>
            <input
              type="number"
              min="0"
              max="100"
              value={form.ageMin}
              onChange={set('ageMin')}
              placeholder="3"
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">до</label>
            <input
              type="number"
              min="0"
              max="100"
              value={form.ageMax}
              onChange={set('ageMax')}
              placeholder="7"
              className={inputClass}
            />
          </div>
        </div>
      </div>
    </>
  )
}
