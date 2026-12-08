'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient, type AttendanceBoard } from '@/lib/b2b/api'

/** The attendance board of one day. The first day is the server's today. */
export function useAttendanceBoard(orgId: string) {
  const [date, setDate] = useState<string | undefined>(undefined)
  const [board, setBoard] = useState<AttendanceBoard | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  /** Loads the day; gives back the board it got, or null if it failed or a newer load won. */
  const load = useCallback(async (): Promise<AttendanceBoard | null> => {
    const mine = ++latest.current
    setLoading(true)
    setFailed(false)
    try {
      const result = await apiClient.getAttendanceBoard(orgId, date)
      if (mine !== latest.current) return null
      setBoard(result)
      return result
    } catch {
      if (mine === latest.current) setFailed(true)
      return null
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }, [orgId, date])

  useEffect(() => {
    void load()
  }, [load])

  return {
    board,
    loading,
    failed,
    reload: load,
    /** the day on screen: the board's own once known */
    day: board?.date ?? date ?? '',
    today: board?.today ?? '',
    setDate,
  }
}
