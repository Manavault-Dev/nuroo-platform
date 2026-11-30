'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * A platform admin (the founder) runs Nuroo itself, so by default they see only the
 * platform tools — not an organization's children, groups or billing. They can still
 * open their own organization's cabinet on purpose; the choice is remembered.
 */
export type PlatformAdminView = 'platform' | 'org'

const STORAGE_KEY = 'nuroo:b2b:adminView'
const CHANGE_EVENT = 'nuroo:b2b:adminViewChanged'

function readView(): PlatformAdminView {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'org' ? 'org' : 'platform'
  } catch {
    return 'platform'
  }
}

export function usePlatformAdminView(): {
  /** null until the stored choice has been read on the client. */
  view: PlatformAdminView | null
  setView: (view: PlatformAdminView) => void
} {
  const [view, setViewState] = useState<PlatformAdminView | null>(null)

  useEffect(() => {
    const sync = () => setViewState(readView())
    sync()
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const setView = useCallback((next: PlatformAdminView) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // storage unavailable — the choice just won't be remembered
    }
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }, [])

  return { view, setView }
}
