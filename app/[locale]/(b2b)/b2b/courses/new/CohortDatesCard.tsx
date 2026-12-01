'use client'

import { CalendarDays } from 'lucide-react'
import { IconBadge } from '@/components/ui/soft'
import { inputClass } from '@/components/ui/Field'
import type { NewCohortCtx } from './useNewCohortPage'

export function CohortDatesCard({ ctx }: { ctx: NewCohortCtx }) {
  const { form, set } = ctx

  return (
    <>
      {/* Dates & Capacity */}
      <div className="bg-white border border-gray-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <h2 className="flex items-center gap-3 text-base font-bold text-gray-900">
          <IconBadge icon={CalendarDays} tone="violet" size="sm" />
          Сроки и вместимость
        </h2>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">
              Дата начала *
            </label>
            <input
              type="date"
              required
              value={form.startDate}
              onChange={set('startDate')}
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">
              Дата окончания *
            </label>
            <input
              type="date"
              required
              value={form.endDate}
              onChange={set('endDate')}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">
              Макс. участников
            </label>
            <input
              type="number"
              min="1"
              max="500"
              required
              value={form.maxParticipants}
              onChange={set('maxParticipants')}
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-1.5 block">
              Стоимость ({form.currency})
            </label>
            <input
              type="number"
              min="0"
              value={form.price}
              onChange={set('price')}
              className={inputClass}
            />
          </div>
        </div>
      </div>
    </>
  )
}
