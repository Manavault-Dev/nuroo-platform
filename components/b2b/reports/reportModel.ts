import { useTranslations } from 'next-intl'
import { apiClient } from '@/lib/b2b/api'

export type ReportData = Awaited<ReturnType<typeof apiClient.getReports>>

export type ReportsTranslator = ReturnType<typeof useTranslations>

export const REPORTS_TIMEOUT_MS = 15000

export const PDF_PAGE_WIDTH_MM = 210

export const PDF_PAGE_HEIGHT_MM = 297

export const PDF_MARGIN_MM = 10

export const PDF_CONTENT_WIDTH_MM = PDF_PAGE_WIDTH_MM - PDF_MARGIN_MM * 2

export function formatReportDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

export function hasReportData(data: NonNullable<ReportData>) {
  return (
    data.childCompletion.length > 0 ||
    data.groupCompletion.length > 0 ||
    data.topParents.length > 0 ||
    data.lowActivity.length > 0 ||
    Boolean(
      data.contentActivity &&
      (data.contentActivity.totalCompleted > 0 || data.contentActivity.byChild.length > 0)
    )
  )
}
