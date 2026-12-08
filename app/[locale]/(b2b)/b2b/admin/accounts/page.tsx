'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePlatformAdminState } from '@/lib/b2b/usePlatformAdmin'
import { catalogFetch } from '@/components/b2b/admin/catalogApi'
import {
  AccountsView,
  type AccountSummary,
  type BlockedAccount,
} from '@/components/b2b/admin/AccountsView'

// Platform admin: find an account and block or unblock it.
export default function AccountsPage() {
  const { user } = useAuth()
  const router = useRouter()
  const adminState = usePlatformAdminState(user?.uid)
  const [blocked, setBlocked] = useState<BlockedAccount[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const loadBlocked = useCallback(async () => {
    setLoadError(null)
    try {
      const res = await catalogFetch<{ accounts: BlockedAccount[] }>('/admin/accounts/blocked')
      setBlocked(res.accounts)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Не удалось загрузить')
    }
  }, [])

  useEffect(() => {
    if (adminState === 'no') router.replace('/b2b')
    if (adminState === 'yes') void loadBlocked()
  }, [adminState, loadBlocked, router])

  if (adminState !== 'yes') {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <AccountsView
      myUid={user?.uid}
      blocked={blocked}
      loadError={loadError}
      onRetry={() => void loadBlocked()}
      onSearch={(q) =>
        catalogFetch<{ accounts: AccountSummary[]; more: boolean }>(
          `/admin/accounts?q=${encodeURIComponent(q)}`
        )
      }
      onBlock={async (uid, reason) => {
        await catalogFetch(`/admin/accounts/${encodeURIComponent(uid)}/block`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        })
        await loadBlocked()
      }}
      onUnblock={async (uid) => {
        await catalogFetch(`/admin/accounts/${encodeURIComponent(uid)}/unblock`, {
          method: 'POST',
          body: JSON.stringify({}),
        })
        await loadBlocked()
      }}
    />
  )
}
