'use client'

import { useEffect, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { apiClient } from '@/lib/b2b/api'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { useBranding } from '@/lib/b2b/brandingContext'
import {
  PDF_CONTENT_WIDTH_MM,
  PDF_MARGIN_MM,
  PDF_PAGE_HEIGHT_MM,
  REPORTS_TIMEOUT_MS,
  ReportData,
  formatReportDate,
  hasReportData,
} from '@/components/b2b/reports/reportModel'
import { buildPdfMarkup } from '@/components/b2b/reports/reportPdf'

export function useReportsContent() {
  const router = useRouter()
  const t = useTranslations('b2b.pages.reports')
  const { user, isLoading: authLoading } = useAuth()
  const { profile, orgId } = usePageAuth()
  const { branding } = useBranding()

  const [data, setData] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [days, setDays] = useState(30)
  const [exportingPdf, setExportingPdf] = useState(false)

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/b2b/login')
    }
  }, [authLoading, user]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch reports whenever orgId or days change
  useEffect(() => {
    if (authLoading || !orgId) return

    let cancelled = false
    setLoading(true)
    setError('')

    const timeoutId = setTimeout(() => {
      if (!cancelled) {
        setError(t('timeoutError'))
        setLoading(false)
      }
    }, REPORTS_TIMEOUT_MS)

    apiClient
      .getReports(orgId, days)
      .then((res) => {
        clearTimeout(timeoutId)
        if (cancelled) return
        if (res.ok) {
          setData(res)
        } else {
          setError(t('loadError'))
        }
      })
      .catch((err) => {
        clearTimeout(timeoutId)
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('loadError'))
          setData(null)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      clearTimeout(timeoutId)
    }
  }, [orgId, days, authLoading, t])

  const handleDownloadCsv = () => {
    if (!data) return
    const rows = data.childCompletion
    const header = [t('child'), t('parent'), t('tasks'), t('percent')]
    const csvRows = rows.map((row) => [
      row.childName,
      row.parentName ?? '',
      `${row.completedTasks}/${row.totalTasks}`,
      `${row.percent}%`,
    ])
    const csvContent = [header, ...csvRows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${t('csvFilePrefix')}-${days}${t('daysFileSuffix')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const canDownloadPdf = Boolean(data && hasReportData(data))

  const handleDownloadPdf = async () => {
    if (!data || !canDownloadPdf) return

    let container: HTMLDivElement | null = null

    try {
      setExportingPdf(true)
      setError('')

      container = document.createElement('div')
      container.setAttribute('aria-hidden', 'true')
      container.style.position = 'fixed'
      container.style.left = '-10000px'
      container.style.top = '0'
      container.style.zIndex = '-1'
      container.style.pointerEvents = 'none'
      const currentOrg = profile?.organizations?.find((o) => o.orgId === orgId)
      container.innerHTML = buildPdfMarkup(data, days, t, branding, currentOrg?.orgName)
      document.body.appendChild(container)

      const images = Array.from(container.querySelectorAll('img'))
      await Promise.all(
        images.map(
          (image) =>
            new Promise<void>((resolve) => {
              if (image.complete) {
                resolve()
                return
              }

              const finalize = () => resolve()
              image.addEventListener('load', finalize, { once: true })
              image.addEventListener('error', finalize, { once: true })
            })
        )
      )

      const [html2canvas, { jsPDF }] = await Promise.all([
        import('html2canvas').then((m) => m.default),
        import('jspdf'),
      ])

      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      })

      const imageData = canvas.toDataURL('image/png')
      const imageHeight = (canvas.height * PDF_CONTENT_WIDTH_MM) / canvas.width
      const pageContentHeight = PDF_PAGE_HEIGHT_MM - PDF_MARGIN_MM * 2
      let remainingHeight = imageHeight

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      })

      pdf.addImage(
        imageData,
        'PNG',
        PDF_MARGIN_MM,
        PDF_MARGIN_MM,
        PDF_CONTENT_WIDTH_MM,
        imageHeight,
        undefined,
        'FAST'
      )
      remainingHeight -= pageContentHeight

      while (remainingHeight > 0) {
        pdf.addPage()
        pdf.addImage(
          imageData,
          'PNG',
          PDF_MARGIN_MM,
          PDF_MARGIN_MM - (imageHeight - remainingHeight),
          PDF_CONTENT_WIDTH_MM,
          imageHeight,
          undefined,
          'FAST'
        )
        remainingHeight -= pageContentHeight
      }

      pdf.save(`${t('pdfFilePrefix')}-${formatReportDate()}.pdf`)
    } catch {
      setError(t('pdfExportError'))
    } finally {
      container?.remove()
      setExportingPdf(false)
    }
  }

  return {
    router,
    t,
    user,
    authLoading,
    profile,
    orgId,
    branding,
    data,
    setData,
    loading,
    setLoading,
    error,
    setError,
    days,
    setDays,
    exportingPdf,
    setExportingPdf,
    handleDownloadCsv,
    canDownloadPdf,
    handleDownloadPdf,
  }
}

export type ReportsCtx = ReturnType<typeof useReportsContent>
