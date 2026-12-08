'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiClient, type ChildPlacement } from '@/lib/b2b/api'

/** Where a child is (admission, group, teacher, programme), read once for the whole profile. */
export function useChildPlacement(orgId: string, childId: string) {
  const [placement, setPlacement] = useState<ChildPlacement | null>(null)
  const [failed, setFailed] = useState(false)

  const reload = useCallback(async () => {
    setFailed(false)
    try {
      setPlacement(await apiClient.getChildPlacement(orgId, childId))
    } catch {
      setFailed(true)
    }
  }, [orgId, childId])

  useEffect(() => {
    void reload()
  }, [reload])

  return { placement, failed, reload: () => void reload() }
}
