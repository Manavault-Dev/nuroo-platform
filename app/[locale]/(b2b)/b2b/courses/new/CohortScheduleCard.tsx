'use client'

import { Clock } from 'lucide-react'
import { IconBadge } from '@/components/ui/soft'
import { inputClass } from '@/components/ui/Field'
import type { NewCohortCtx } from './useNewCohortPage'
import { WEEKDAYS } from './newCohortHelpers'

export function CohortScheduleCard({ ctx }: { ctx: NewCohortCtx }) {
  const { form, set, setForm, toggleWeekday } = ctx

  return (
    <>
      {/* Schedule */}
      <div className="bg-white border border-gray-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <h2 className="flex items-center gap-3 text-base font-bold text-gray-900">
          <IconBadge icon={Clock} tone="emerald" size="sm" />
          Расписание
        </h2>

        <div className="flex gap-3">
          {(['manual', 'recurring'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setForm((f) => ({ ...f, scheduleType: type }))}
              className={`flex-1 min-h-[48px] py-3 px-3 rounded-2xl text-sm font-semibold border transition-colors ${
                form.scheduleType === type
                  ? 'bg-primary-50 border-primary-400 text-primary-700'
                  : 'border-gray-200 text-gray-600 hover:border-gray-300'
              }`}
            >
              {type === 'manual' ? 'Вручную' : 'По расписанию'}
            </button>
          ))}
        </div>

        {form.scheduleType === 'manual' && (
          <p className="text-sm text-gray-500">
            Занятия добавляете по одному после создания группы.
          </p>
        )}

        {form.scheduleType === 'recurring' && (
          <div className="space-y-4">
            <div>
              <label className="text-sm font-semibold text-gray-700 mb-2 block">Дни недели</label>
              <div className="flex gap-2 flex-wrap">
                {WEEKDAYS.map(({ n, short }) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => toggleWeekday(n)}
                    className={`w-12 h-12 rounded-2xl text-sm font-semibold border transition-colors ${
                      form.weekdays.includes(n)
                        ? 'bg-primary-500 border-primary-500 text-white'
                        : 'border-gray-200 text-gray-600 hover:border-primary-300'
                    }`}
                  >
                    {short}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-semibold text-gray-700 mb-1.5 block">Начало</label>
                <input
                  type="time"
                  value={form.recStartTime}
                  onChange={set('recStartTime')}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-gray-700 mb-1.5 block">Конец</label>
                <input
                  type="time"
                  value={form.recEndTime}
                  onChange={set('recEndTime')}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold text-gray-700 mb-1.5 block">
                Создавать занятия до
              </label>
              <input
                type="date"
                value={form.repeatUntil}
                onChange={set('repeatUntil')}
                min={form.startDate || undefined}
                max={form.endDate || undefined}
                className={inputClass}
              />
              <p className="text-xs text-gray-400 mt-1">
                Система автоматически создаст занятия по выбранным дням
              </p>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
