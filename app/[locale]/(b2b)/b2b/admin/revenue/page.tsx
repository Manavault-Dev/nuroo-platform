'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePlatformAdminState } from '@/lib/b2b/usePlatformAdmin'
import { metricsRange } from '@/lib/b2b/adminMetrics'
import { catalogFetch } from '@/components/b2b/admin/catalogApi'
import { RevenueView } from '@/components/b2b/admin/RevenueView'
import type { PeriodChoice } from '@/components/b2b/admin/PeriodPicker'
import type { DayRange, RevenueEntry, RevenueResponse } from '@/components/b2b/admin/metricsTypes'

// The revenue ledger: Finik payments and the cash and transfers the founder writes down.
export default function RevenuePage() {
  const { user } = useAuth()
  const router = useRouter()
  const adminState = usePlatformAdminState(user?.uid)

  const [choice, setChoice] = useState<PeriodChoice>('thisYear')
  const [range, setRange] = useState<DayRange>(() => metricsRange('thisYear'))
  const [data, setData] = useState<RevenueResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (period: DayRange) => {
    setLoading(true)
    setError(null)
    try {
      setData(
        await catalogFetch<RevenueResponse>(`/admin/revenue?from=${period.from}&to=${period.to}`)
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить данные')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (adminState === 'no') router.replace('/b2b')
    if (adminState === 'yes') void load(range)
  }, [adminState, range, load, router])

  if (adminState !== 'yes') {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <RevenueView
      choice={choice}
      range={range}
      onPeriodChange={(c, r) => {
        setChoice(c)
        setRange(r)
      }}
      data={data}
      loading={loading}
      error={error}
      onRetry={() => void load(range)}
      onChanged={() => void load(range)}
      onDelete={async (entry: RevenueEntry) => {
        await catalogFetch(`/admin/revenue/${entry.id}`, { method: 'DELETE' })
        await load(range)
      }}
    />
  )
}
