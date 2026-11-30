'use client'

import { useEffect, useState } from 'react'
import { ImageOff } from 'lucide-react'

interface Props {
  /** Fetches the picture (it needs the user's login, so a plain src won't do). */
  load: () => Promise<string>
  /** Changes when a different picture is meant — re-fetches. */
  cacheKey: string
  alt: string
  className?: string
}

/** An image that is loaded with authorization; shows a quiet placeholder meanwhile. */
export function AuthImage({ load, cacheKey, alt, className = '' }: Props) {
  const [state, setState] = useState<{ key: string; url: string | null; failed: boolean }>({
    key: cacheKey,
    url: null,
    failed: false,
  })

  useEffect(() => {
    let cancelled = false
    load()
      .then((url) => {
        if (!cancelled) setState({ key: cacheKey, url, failed: false })
      })
      .catch(() => {
        if (!cancelled) setState({ key: cacheKey, url: null, failed: true })
      })
    return () => {
      cancelled = true
    }
    // `load` is recreated every render; the key says when the picture changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey])

  const current = state.key === cacheKey ? state : { key: cacheKey, url: null, failed: false }

  if (current.failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-gray-100 text-gray-300 ${className}`}
      >
        <ImageOff className="w-6 h-6" aria-hidden="true" />
      </div>
    )
  }
  if (!current.url) {
    return <div aria-hidden="true" className={`animate-pulse bg-gray-100 ${className}`} />
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={current.url} alt={alt} className={className} draggable={false} />
}
