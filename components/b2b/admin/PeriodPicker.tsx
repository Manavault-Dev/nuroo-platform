'use client'

import { useEffect, useId, useState } from 'react'
import { inputClass } from '@/components/ui/Field'
import {
  METRICS_PRESETS,
  MAX_METRICS_DAYS,
  isMetricsRange,
  metricsRange,
  type MetricsPreset,
} from '@/lib/b2b/adminMetrics'
import type { DayRange } from '@/components/b2b/admin/metricsTypes'

export type PeriodChoice = MetricsPreset | 'custom'

/**
 * The period of a report: one tap for the usual ones, or any two days. Dates typed by hand
 * are applied only once both are valid, so the page never asks for a broken range.
 */
export function PeriodPicker({
  choice,
  range,
  onChange,
}: {
  choice: PeriodChoice
  range: DayRange
  onChange: (choice: PeriodChoice, range: DayRange) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState(range)
  useEffect(() => setDraft(range), [range])
  const draftValid = isMetricsRange(draft)

  const chip = (active: boolean) =>
    `min-h-[40px] whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors sm:min-h-0 sm:py-1.5 ${
      active
        ? 'bg-gray-900 text-white'
        : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
    }`

  const setDay = (key: keyof DayRange, value: string) => {
    const next = { ...draft, [key]: value }
    setDraft(next)
    if (isMetricsRange(next)) onChange('custom', next)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Период">
        {METRICS_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={choice === p.id}
            onClick={() => onChange(p.id, metricsRange(p.id))}
            className={chip(choice === p.id)}
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={choice === 'custom'}
          onClick={() => onChange('custom', range)}
          className={chip(choice === 'custom')}
        >
          Свои даты
        </button>
      </div>
      {choice === 'custom' && (
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor={`${id}-from`} className="mb-1 block text-xs font-medium text-gray-500">
              С
            </label>
            <input
              id={`${id}-from`}
              type="date"
              value={draft.from}
              max={draft.to || undefined}
              onChange={(e) => setDay('from', e.target.value)}
              className={`${inputClass} w-44`}
            />
          </div>
          <div>
            <label htmlFor={`${id}-to`} className="mb-1 block text-xs font-medium text-gray-500">
              По
            </label>
            <input
              id={`${id}-to`}
              type="date"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(e) => setDay('to', e.target.value)}
              className={`${inputClass} w-44`}
            />
          </div>
          {!draftValid && (
            <p role="alert" className="pb-2 text-xs text-red-600">
              Проверьте даты: начало не позже конца, не больше {MAX_METRICS_DAYS} дней.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
