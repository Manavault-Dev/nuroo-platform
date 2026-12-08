'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { apiClient, type BoardRow, type BoardState, type ChildSummary } from '@/lib/b2b/api'
import { formatMoney } from '@/lib/b2b/expenseForm'
import {
  countBoard,
  matchesBoardFilter,
  monthName,
  owedBy,
  type BoardFilter,
} from '@/lib/b2b/paymentBoard'

const NONE = { state: 'none' as BoardState }

/**
 * Who has paid, for the list of children: it reads the same month board as the Finance page, so
 * the two never disagree, and a debt from an earlier month shows here too. `enabled` is false for
 * people who may not see money; then nothing is loaded and the column and its filters are not shown.
 */
export function useChildPayments(
  orgId: string | undefined,
  enabled: boolean,
  children: ChildSummary[]
) {
  const t = useTranslations('b2b.pages.children')
  const locale = useLocale()
  const router = useRouter()
  const [rows, setRows] = useState<Map<string, BoardRow> | null>(null)
  const [month, setMonth] = useState('')
  const [filter, setFilter] = useState<BoardFilter>('all')

  useEffect(() => {
    if (!enabled || !orgId) return
    let cancelled = false
    apiClient
      .getPaymentBoard(orgId)
      .then((res) => {
        if (cancelled) return
        setRows(new Map(res.rows.map((r) => [r.childId, r])))
        setMonth(res.month)
      })
      .catch(() => {
        // No access to money, or it did not load: the list works without the column.
        if (!cancelled) setRows(null)
      })
    return () => {
      cancelled = true
    }
  }, [enabled, orgId])

  const mine = useMemo(
    () =>
      rows
        ? children.map((c) => rows.get(c.id) ?? { ...NONE, debt: { total: 0, overdue: 0 } })
        : [],
    [children, rows]
  )
  const counts = useMemo(() => (rows ? countBoard(mine) : null), [rows, mine])
  const owed = useMemo(() => owedBy(mine), [mine])

  const labels: Record<BoardState, string> = {
    paid: t('paymentPaid'),
    partial: t('paymentPartial'),
    overdue: t('paymentOverdue'),
    pending: t('paymentPending'),
    none: t('paymentNone'),
  }

  return {
    /** false: this person does not see payments */
    enabled: rows !== null,
    counts,
    /** what the children in the list still owe */
    owed,
    filter,
    setFilter,
    monthLabel: month ? monthName(month, locale) : '',
    /** the children that match the chosen filter */
    apply: (list: ChildSummary[]) =>
      rows ? list.filter((c) => matchesBoardFilter(rows.get(c.id)?.state ?? 'none', filter)) : list,
    viewOf: (childId: string): BoardState => rows?.get(childId)?.state ?? 'none',
    label: (childId: string): string => labels[rows?.get(childId)?.state ?? 'none'],
    /** the amount still owed, for the hover text */
    title: (childId: string): string => {
      const row = rows?.get(childId)
      if (!row || row.debt.total <= 0) return t('paymentOpen')
      return formatMoney(row.debt.total, locale)
    },
    open: (e: React.MouseEvent) => {
      e.stopPropagation()
      router.push('/b2b/finance?tab=invoices')
    },
  }
}
