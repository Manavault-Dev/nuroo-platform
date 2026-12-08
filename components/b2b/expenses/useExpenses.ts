'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiClient, type ExpenseCategory, type ExpenseList } from '@/lib/b2b/api'
import { presetRange, type PeriodPreset } from '@/lib/b2b/reportPeriod'

export const EXPENSE_PERIODS: PeriodPreset[] = ['thisMonth', 'lastMonth', 'thisQuarter', 'thisYear']

/**
 * What the Expenses tab shows: the period and filters the person chose, the categories, and the
 * expenses that match. A slow answer for an earlier choice never replaces a newer one.
 */
export function useExpenses(orgId: string | null, branchId: string) {
  const [period, setPeriod] = useState<PeriodPreset>('thisMonth')
  const [categoryId, setCategoryId] = useState('')
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [data, setData] = useState<ExpenseList | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  const range = useMemo(() => presetRange(period), [period])

  const loadCategories = useCallback(async () => {
    if (!orgId) return
    try {
      setCategories(await apiClient.getExpenseCategories(orgId))
    } catch {
      // the list below reports its own failure; the form simply has no categories to offer
    }
  }, [orgId])

  const reload = useCallback(async () => {
    if (!orgId) return
    const mine = ++latest.current
    setLoading(true)
    setFailed(false)
    try {
      const list = await apiClient.getExpenses(orgId, {
        from: range.from,
        to: range.to,
        branchId: branchId || undefined,
        categoryId: categoryId || undefined,
      })
      if (mine === latest.current) setData(list)
    } catch {
      if (mine === latest.current) setFailed(true)
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }, [orgId, range.from, range.to, branchId, categoryId])

  useEffect(() => {
    void loadCategories()
  }, [loadCategories])

  useEffect(() => {
    void reload()
  }, [reload])

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  return {
    period,
    setPeriod,
    categoryId,
    setCategoryId,
    categories,
    categoryById,
    data,
    loading,
    failed,
    reload,
    loadCategories,
  }
}
