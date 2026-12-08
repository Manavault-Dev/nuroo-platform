'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePlatformAdminState } from '@/lib/b2b/usePlatformAdmin'
import { metricsRange } from '@/lib/b2b/adminMetrics'
import { adminDownload, catalogFetch } from '@/components/b2b/admin/catalogApi'
import { MetricsView } from '@/components/b2b/admin/MetricsView'
import type { PeriodChoice } from '@/components/b2b/admin/PeriodPicker'
import type {
  DayRange,
  MetricsReport,
  OrgOption,
  RevenueReport,
  RevenueResponse,
  TestConfig,
} from '@/components/b2b/admin/metricsTypes'

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : 'Не удалось загрузить данные'

// The founder's metrics: money, growth, activity and retention for any period, and the same
// as an Excel report.
export default function MetricsPage() {
  const { user } = useAuth()
  const router = useRouter()
  const adminState = usePlatformAdminState(user?.uid)

  const [choice, setChoice] = useState<PeriodChoice>('last30')
  const [range, setRange] = useState<DayRange>(() => metricsRange('last30'))
  const [metrics, setMetrics] = useState<MetricsReport | null>(null)
  const [revenue, setRevenue] = useState<RevenueReport | null>(null)
  const [orgs, setOrgs] = useState<OrgOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const load = useCallback(async (period: DayRange, refresh = false) => {
    setLoading(true)
    setError(null)
    const qs = `from=${period.from}&to=${period.to}`
    try {
      const [m, r] = await Promise.all([
        catalogFetch<MetricsReport>(`/admin/metrics?${qs}${refresh ? '&refresh=1' : ''}`),
        catalogFetch<RevenueResponse>(`/admin/revenue?${qs}`),
      ])
      setMetrics(m)
      setRevenue(r.report)
      setOrgs(r.orgs)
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

  // Marking test accounts changes every number, so the page reads them again.
  const saveTests = async (config: TestConfig) => {
    await catalogFetch('/admin/test-accounts', { method: 'PUT', body: JSON.stringify(config) })
    await load(range)
  }

  const download = async () => {
    setDownloading(true)
    setDownloadError(null)
    try {
      await adminDownload(
        `/admin/report?from=${range.from}&to=${range.to}&lang=ru`,
        `nuroo-report_${range.from}_${range.to}.xlsx`
      )
    } catch (err) {
      setDownloadError(errorText(err))
    } finally {
      setDownloading(false)
    }
  }

  if (adminState !== 'yes') {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <MetricsView
      choice={choice}
      range={range}
      onPeriodChange={(c, r) => {
        setChoice(c)
        setRange(r)
      }}
      metrics={metrics}
      revenue={revenue}
      orgs={orgs}
      onSaveTests={saveTests}
      loading={loading}
      error={error}
      onRefresh={() => void load(range, true)}
      onRetry={() => void load(range)}
      onDownload={() => void download()}
      downloading={downloading}
      downloadError={downloadError}
    />
  )
}
