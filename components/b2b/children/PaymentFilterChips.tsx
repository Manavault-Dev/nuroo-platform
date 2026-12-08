'use client'

import { useTranslations } from 'next-intl'
import type { BoardCounts, BoardFilter } from '@/lib/b2b/paymentBoard'

const FILTERS = [
  ['all', 'filterAll'],
  ['owe', 'filterUnpaid'],
  ['paid', 'filterPaid'],
  ['none', 'filterNone'],
] as const

/** Narrow the list of children by this month's payment, each choice with how many it holds. */
export function PaymentFilterChips({
  counts,
  value,
  onChange,
  monthLabel,
}: {
  counts: BoardCounts
  value: BoardFilter
  onChange: (filter: BoardFilter) => void
  /** "декабрь 2026 г.": the month the payments are for */
  monthLabel: string
}) {
  const t = useTranslations('b2b.pages.children')
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {FILTERS.map(([filter, key]) => (
        <button
          key={filter}
          type="button"
          aria-pressed={value === filter}
          onClick={() => onChange(filter)}
          className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
            value === filter
              ? 'bg-gray-900 text-white'
              : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
          }`}
        >
          {t(key)} <span className="tabular-nums opacity-70">{counts[filter]}</span>
        </button>
      ))}
      {monthLabel && (
        <span className="ml-auto text-xs text-gray-400">
          {t('paymentFor', { month: monthLabel })}
        </span>
      )}
    </div>
  )
}
