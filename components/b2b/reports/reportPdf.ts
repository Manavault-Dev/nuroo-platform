import { type OrgBranding } from '@/lib/b2b/brandingContext'
import { resolveBrandingAccent } from '@/lib/b2b/themePresets'
import {
  ReportData,
  ReportsTranslator,
  formatReportDate,
} from '@/components/b2b/reports/reportModel'

export function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function renderPdfSection(title: string, content: string) {
  return `
    <section style="margin: 0 0 24px;">
      <h2 style="margin: 0 0 12px; font-size: 16px; font-weight: 700; color: #111827;">
        ${escapeHtml(title)}
      </h2>
      ${content}
    </section>
  `
}

export function renderPdfTable(
  headers: string[],
  rows: Array<Array<string | number>>,
  emptyText: string
) {
  if (rows.length === 0) {
    return `<p style="margin: 0; font-size: 12px; color: #6b7280;">${escapeHtml(emptyText)}</p>`
  }

  const headerCells = headers
    .map(
      (header) => `
        <th style="padding: 8px 10px; border: 1px solid #d1d5db; background: #f3f4f6; text-align: left; font-size: 12px;">
          ${escapeHtml(header)}
        </th>
      `
    )
    .join('')

  const bodyRows = rows
    .map(
      (row) => `
        <tr>
          ${row
            .map(
              (cell) => `
                <td style="padding: 8px 10px; border: 1px solid #e5e7eb; font-size: 12px; vertical-align: top;">
                  ${escapeHtml(cell)}
                </td>
              `
            )
            .join('')}
        </tr>
      `
    )
    .join('')

  return `
    <table style="width: 100%; border-collapse: collapse;">
      <thead>
        <tr>${headerCells}</tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `
}

export function buildPdfMarkup(
  data: NonNullable<ReportData>,
  days: number,
  t: ReportsTranslator,
  branding?: OrgBranding | null,
  orgName?: string
) {
  const sections = [
    renderPdfSection(
      t('childCompletion'),
      renderPdfTable(
        [t('child'), t('parent'), t('tasks'), t('percent')],
        data.childCompletion.map((row) => [
          row.childName,
          row.parentName ?? '-',
          `${row.completedTasks} / ${row.totalTasks}`,
          `${row.percent}%`,
        ]),
        t('noChildren')
      )
    ),
    renderPdfSection(
      t('groupCompletion'),
      renderPdfTable(
        [t('group'), t('specialist'), t('childrenCount'), t('tasks'), t('percent')],
        data.groupCompletion.map((group) => [
          group.groupName,
          group.specialistName ?? '-',
          group.childCount,
          `${group.completedTasks} / ${group.totalTasks}`,
          `${group.percent}%`,
        ]),
        t('noGroups')
      )
    ),
    renderPdfSection(
      t('topParents'),
      renderPdfTable(
        [t('rank'), t('parent'), t('last7Days'), t('last30Days')],
        data.topParents.map((parent, index) => [
          index + 1,
          parent.parentName,
          parent.completedLast7,
          parent.completedLast30,
        ]),
        t('noActivity')
      )
    ),
    renderPdfSection(
      t('lowActivity'),
      renderPdfTable(
        [t('parent'), t('last7Days'), t('last30Days')],
        data.lowActivity.map((parent) => [parent.parentName, 0, parent.completedLast30]),
        t('noLowActivity')
      )
    ),
  ]

  if (data.contentActivity) {
    sections.push(
      renderPdfSection(
        t('contentActivity'),
        `
          <div style="margin: 0 0 12px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px;">
            <div style="padding: 12px; border: 1px solid #e5e7eb; background: #f9fafb; border-radius: 8px;">
              <div style="font-size: 12px; color: #6b7280;">${escapeHtml(t('totalCompleted'))}</div>
              <div style="margin-top: 4px; font-size: 20px; font-weight: 700; color: #111827;">
                ${escapeHtml(data.contentActivity.totalCompleted)}
              </div>
            </div>
            <div style="padding: 12px; border: 1px solid #e5e7eb; background: #f9fafb; border-radius: 8px;">
              <div style="font-size: 12px; color: #6b7280;">${escapeHtml(t('last7Days'))}</div>
              <div style="margin-top: 4px; font-size: 20px; font-weight: 700; color: #111827;">
                ${escapeHtml(data.contentActivity.completedLast7Days)}
              </div>
            </div>
            <div style="padding: 12px; border: 1px solid #e5e7eb; background: #f9fafb; border-radius: 8px;">
              <div style="font-size: 12px; color: #6b7280;">${escapeHtml(t('last30Days'))}</div>
              <div style="margin-top: 4px; font-size: 20px; font-weight: 700; color: #111827;">
                ${escapeHtml(data.contentActivity.completedLast30Days)}
              </div>
            </div>
          </div>
          ${renderPdfTable(
            [t('child'), t('tasks')],
            data.contentActivity.byChild.map((item) => [item.childId, item.count]),
            t('pdfNoData')
          )}
        `
      )
    )
  }

  const primary = resolveBrandingAccent(branding)
  const displayName = branding?.name || orgName || ''

  const logoHtml = branding?.logo
    ? `<img src="${escapeHtml(branding.logo)}" alt="logo" style="height: 40px; max-width: 140px; object-fit: contain;" />`
    : ''

  return `
    <div style="width: 794px; background: #ffffff; color: #111827; font-family: Arial, sans-serif;">
      <!-- Branded Header -->
      <div style="background: ${escapeHtml(primary)}; padding: 24px 32px; display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 12px;">
          ${logoHtml}
          <div>
            ${displayName ? `<div style="font-size: 18px; font-weight: 700; color: #ffffff;">${escapeHtml(displayName)}</div>` : ''}
            <div style="font-size: 13px; color: rgba(255,255,255,0.8); margin-top: 2px;">${escapeHtml(t('title'))}</div>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 11px; color: rgba(255,255,255,0.7);">${escapeHtml(t('period'))} ${days} ${escapeHtml(t('days'))}</div>
          <div style="font-size: 11px; color: rgba(255,255,255,0.6); margin-top: 2px;">${escapeHtml(formatReportDate())}</div>
        </div>
      </div>

      <!-- Report body -->
      <div style="padding: 28px 32px;">
        ${sections.join('')}
      </div>

      <!-- Footer -->
      <div style="border-top: 1px solid #e5e7eb; padding: 12px 32px; display: flex; justify-content: space-between; align-items: center;">
        ${displayName ? `<span style="font-size: 10px; color: #9ca3af;">${escapeHtml(displayName)}</span>` : '<span></span>'}
        <span style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; border: 1px solid #ccfbf1; border-radius: 999px; background: #ffffff; color: #9ca3af; font-size: 10px; line-height: 1;">
          <span style="display: inline-flex; width: 18px; height: 18px; overflow: hidden; border-radius: 999px; background: #f0fdfa; border: 1px solid #ccfbf1;">
            <img src="/mascot-1.svg" alt="Nuroo" style="width: 18px; height: 18px; object-fit: cover;" />
          </span>
          <span>${escapeHtml(t('poweredByPrefix'))} <span style="font-weight: 700; color: #0f766e;">Nuroo</span></span>
        </span>
      </div>
    </div>
  `
}
