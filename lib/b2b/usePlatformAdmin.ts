'use client'

import { useEffect, useState } from 'react'
import { doc, getDoc, type Firestore } from 'firebase/firestore'
import { db as _db } from '@/lib/firebase/config'

export type PlatformAdminState = 'checking' | 'yes' | 'no'

/**
 * Is the signed-in user a platform admin (users/{uid}.platformRole)?
 * Best-effort: any failure means "no". Platform admins run Nuroo — they are
 * never its customers, so billing walls must not apply to them.
 */
export function usePlatformAdminState(uid: string | null | undefined): PlatformAdminState {
  const [result, setResult] = useState<{ uid: string; isAdmin: boolean } | null>(null)

  useEffect(() => {
    if (!uid || !_db) return
    let cancelled = false
    void getDoc(doc(_db as Firestore, 'users', uid))
      .then((snap) => {
        const data = snap.data() as Record<string, unknown> | undefined
        if (!cancelled) setResult({ uid, isAdmin: data?.platformRole === 'platform_admin' })
      })
      .catch(() => {
        if (!cancelled) setResult({ uid, isAdmin: false })
      })
    return () => {
      cancelled = true
    }
  }, [uid])

  // Only trust the answer for the user it was fetched for (account switching).
  if (!uid || result?.uid !== uid) return uid ? 'checking' : 'no'
  return result.isAdmin ? 'yes' : 'no'
}

export function usePlatformAdmin(uid: string | null | undefined): boolean {
  return usePlatformAdminState(uid) === 'yes'
}
