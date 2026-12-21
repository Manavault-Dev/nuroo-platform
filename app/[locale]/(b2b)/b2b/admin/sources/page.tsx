'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePlatformAdminState } from '@/lib/b2b/usePlatformAdmin'
import { metricsRange } from '@/lib/b2b/adminMetrics'
import { catalogFetch } from '@/components/b2b/admin/catalogApi'
import { SourcesView } from '@/components/b2b/admin/SourcesView'
import type { PeriodChoice } from '@/components/b2b/admin/PeriodPicker'
import type { DayRange } from '@/components/b2b/admin/metricsTypes'
import type { SourcesReport } from '@/components/b2b/admin/sourcesTypes'

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : 'Не удалось загрузить данные'

// Platform admin: downloads from the stores, where website visitors come from, and Google searches.
export default function SourcesPage() {
  const { user } = useAuth()
  const router = useRouter()
  const adminState = usePlatformAdminState(user?.uid)

  const [choice, setChoice] = useState<PeriodChoice>('last30')
  const [range, setRange] = useState<DayRange>(() => metricsRange('last30'))
  const [report, setReport] = useState<SourcesReport | null>(null)
  const [serverAccount, setServerAccount] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (period: DayRange, refresh = false) => {
    setLoading(true)
    setError(null)
    try {
      setReport(
        await catalogFetch<SourcesReport>(
          `/admin/sources?from=${period.from}&to=${period.to}${refresh ? '&refresh=1' : ''}`
        )
      )
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (adminState === 'no') router.replace('/b2b')
    if (adminState === 'yes') void load(range)
  }, [adminState, range, load, router])

  useEffect(() => {
    if (adminState !== 'yes') return
    catalogFetch<{ email: string | null }>('/admin/sources/identity')
      .then((r) => setServerAccount(r.email))
      .catch(() => setServerAccount(null))
  }, [adminState])

  if (adminState !== 'yes') {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <SourcesView
      choice={choice}
      range={range}
      onPeriodChange={(c, r) => {
        setChoice(c)
        setRange(r)
      }}
      report={report}
      serverAccount={serverAccount}
      loading={loading}
      error={error}
      onRefresh={() => void load(range, true)}
      onRetry={() => void load(range)}
    />
  )
}
