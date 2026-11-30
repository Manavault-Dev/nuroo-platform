'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePlatformAdminState } from '@/lib/b2b/usePlatformAdmin'
import { catalogFetch } from '@/components/b2b/admin/catalogApi'
import { PulseView, type PulseDays } from '@/components/b2b/admin/PulseView'
import type { PulseReport } from '@/components/b2b/admin/pulseTypes'

// The founder's weekly look at whether organizations — and the parents they
// invite — are actually getting in. Numbers come from the platform database;
// behavior over time (retention) and crashes live in Amplitude and Sentry.
export default function PulsePage() {
  const { user } = useAuth()
  const router = useRouter()
  const adminState = usePlatformAdminState(user?.uid)

  const [days, setDays] = useState<PulseDays>(7)
  const [report, setReport] = useState<PulseReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (window: PulseDays, refresh = false) => {
    setLoading(true)
    setError(null)
    try {
      setReport(
        await catalogFetch<PulseReport>(`/admin/pulse?days=${window}${refresh ? '&refresh=1' : ''}`)
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить данные')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (adminState === 'no') router.replace('/b2b')
    if (adminState === 'yes') void load(days)
  }, [adminState, days, load, router])

  if (adminState !== 'yes') {
    return (
      <div className="p-8 flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <PulseView
      days={days}
      onDaysChange={setDays}
      report={report}
      loading={loading}
      error={error}
      onRefresh={() => void load(days, true)}
      onRetry={() => void load(days)}
    />
  )
}
