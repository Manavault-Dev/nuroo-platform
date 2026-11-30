'use client'

import { useCallback, useEffect, useState } from 'react'
import { readPinned, writePinned } from './sidebarRail'

/** Whether the menu is pinned open, remembered between visits on this computer. */
export function useSidebarPinned(): [boolean, () => void] {
  // Start from the default on the server and the first render, then read the saved choice,
  // so the page does not mismatch what the server sent.
  const [pinned, setPinned] = useState(false)

  useEffect(() => {
    setPinned(readPinned(window.localStorage))
  }, [])

  const toggle = useCallback(() => {
    setPinned((current) => {
      const next = !current
      writePinned(window.localStorage, next)
      return next
    })
  }, [])

  return [pinned, toggle]
}
