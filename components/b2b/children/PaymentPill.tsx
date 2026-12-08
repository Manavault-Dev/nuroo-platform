'use client'

import type { BoardState } from '@/lib/b2b/api'

const STYLES: Record<BoardState, string> = {
  paid: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200',
  partial: 'bg-amber-100 text-amber-700 hover:bg-amber-200',
  pending: 'bg-sky-100 text-sky-700 hover:bg-sky-200',
  overdue: 'bg-rose-100 text-rose-700 hover:bg-rose-200',
  none: 'bg-gray-100 text-gray-500 hover:bg-gray-200',
}

const DOTS: Record<BoardState, string> = {
  paid: 'bg-emerald-500',
  partial: 'bg-amber-500',
  pending: 'bg-sky-400',
  overdue: 'bg-rose-500',
  none: 'bg-gray-300',
}

/** This month's payment of a child, as a small coloured label that opens the payments. */
export function PaymentPill({
  view,
  label,
  title,
  onClick,
}: {
  view: BoardState
  label: string
  /** the amount and due day, shown on hover */
  title: string
  onClick: (e: React.MouseEvent) => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${STYLES[view]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[view]}`} />
      {label}
    </button>
  )
}
