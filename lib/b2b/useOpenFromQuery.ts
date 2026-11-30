'use client'

import { useEffect, useRef } from 'react'

/**
 * Opens a form when the page is reached with `?name=1` (the dashboard's quick actions
 * link this way), then removes the parameter so reloading or closing the form does not
 * bring it back. Runs once, when the page first appears.
 */
export function useOpenFromQuery(name: string, open: () => void): void {
  const openRef = useRef(open)
  openRef.current = open

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get(name) !== '1') return
    url.searchParams.delete(name)
    window.history.replaceState(window.history.state, '', url.toString())
    openRef.current()
  }, [name])
}
