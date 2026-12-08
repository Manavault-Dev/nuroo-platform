'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient, type PaymentBoard } from '@/lib/b2b/api'
import { matchesBoardFilter, monthOfDay, type BoardFilter } from '@/lib/b2b/paymentBoard'

/**
 * The month board a person is looking at: the month, the filter, and the board for them. A slow
 * answer for an earlier month never replaces the one for the month now on screen.
 */
export function usePaymentBoard(orgId: string, branchId: string) {
  const [month, setMonth] = useState<string | undefined>(undefined)
  const [filter, setFilter] = useState<BoardFilter>('all')
  const [board, setBoard] = useState<PaymentBoard | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  const load = useCallback(async () => {
    const mine = ++latest.current
    setLoading(true)
    setFailed(false)
    try {
      const result = await apiClient.getPaymentBoard(orgId, {
        month,
        branchId: branchId || undefined,
      })
      if (mine === latest.current) setBoard(result)
    } catch {
      if (mine === latest.current) setFailed(true)
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }, [orgId, month, branchId])

  useEffect(() => {
    void load()
  }, [load])

  const shown = board?.rows.filter((r) => matchesBoardFilter(r.state, filter)) ?? []
  /** the month on screen: the board's own once it is known, so "this month" is the server's */
  const activeMonth = board?.month ?? month ?? ''
  const currentMonth = board ? monthOfDay(board.today) : ''

  return {
    board,
    shown,
    filter,
    setFilter,
    month: activeMonth,
    setMonth,
    currentMonth,
    loading,
    failed,
    reload: load,
  }
}
