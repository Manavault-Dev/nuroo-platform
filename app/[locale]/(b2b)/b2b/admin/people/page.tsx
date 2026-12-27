'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePlatformAdminState } from '@/lib/b2b/usePlatformAdmin'
import { adminDownload, catalogFetch } from '@/components/b2b/admin/catalogApi'
import { PeopleView } from '@/components/b2b/admin/PeopleView'
import type { PeopleReport } from '@/components/b2b/admin/peopleTypes'

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : 'Не удалось загрузить данные'

// Platform admin: every account and organization, with country, device and stage; as Excel too.
export default function PeoplePage() {
  const { user } = useAuth()
  const router = useRouter()
  const adminState = usePlatformAdminState(user?.uid)

  const [report, setReport] = useState<PeopleReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const load = useCallback(async (refresh = false) => {
    setLoading(true)
    setError(null)
    try {
      setReport(await catalogFetch<PeopleReport>(`/admin/people${refresh ? '?refresh=1' : ''}`))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (adminState === 'no') router.replace('/b2b')
    if (adminState === 'yes') void load()
  }, [adminState, load, router])

  const download = async () => {
    setDownloading(true)
    setDownloadError(null)
    try {
      await adminDownload('/admin/people.xlsx', 'nuroo-people.xlsx')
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
    <PeopleView
      report={report}
      loading={loading}
      error={error}
      onRefresh={() => void load(true)}
      onRetry={() => void load()}
      onDownload={() => void download()}
      downloading={downloading}
      downloadError={downloadError}
    />
  )
}
