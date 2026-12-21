'use client'

import { useTranslations } from 'next-intl'
import type { BoardCounts, BoardFilter } from '@/lib/b2b/paymentBoard'
import { choiceChip, chipCount } from '@/components/b2b/children/ChildrenFilterBar'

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
          className={choiceChip(value === filter)}
        >
          {t(key)}
          <span className={chipCount(value === filter)}>{counts[filter]}</span>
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
