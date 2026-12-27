import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { SourcesView } from '@/components/b2b/admin/SourcesView'
import type { SourcesReport } from '@/components/b2b/admin/sourcesTypes'

const store = {
  from: '2026-12-01',
  to: '2026-12-20',
  total: 42,
  byCountry: [
    { name: 'KG', value: 30 },
    { name: 'KZ', value: 12 },
  ],
  note: 'Apple не показывает страны с очень малым числом скачиваний',
}

const report = (over: Partial<SourcesReport> = {}): SourcesReport => ({
  generatedAt: '2026-12-21T06:00:00Z',
  range: { from: '2026-12-01', to: '2026-12-20' },
  appStore: { status: 'ok', data: store },
  googlePlay: { status: 'not_configured', missing: ['PLAY_REPORTS_BUCKET', 'PLAY_PACKAGE_NAME'] },
  web: { status: 'error', message: 'Amplitude refused the keys (HTTP 401).' },
  searchConsole: {
    status: 'ok',
    data: {
      from: '2026-12-01',
      to: '2026-12-18',
      clicks: 30,
      impressions: 900,
      queries: [{ name: 'детский центр бишкек', clicks: 12, impressions: 300, position: 4.3 }],
      countries: [{ name: 'KG', clicks: 25, impressions: 700, position: 9 }],
      pages: [{ name: 'https://usenuroo.com/', clicks: 20, impressions: 500, position: 8 }],
      note: 'Google показывает данные с задержкой 3 дня',
    },
  },
  ...over,
})

const view = (props: Partial<Parameters<typeof SourcesView>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(SourcesView, {
      choice: 'last30',
      range: { from: '2026-12-01', to: '2026-12-20' },
      onPeriodChange: vi.fn(),
      report: report(),
      serverAccount: 'nuroo-api@nuroo-2.iam.gserviceaccount.com',
      loading: false,
      error: null,
      onRefresh: vi.fn(),
      onRetry: vi.fn(),
      ...props,
    })
  )

describe('downloads and sources page', () => {
  it('shows each source on its own: data, what to do, and why it failed', () => {
    const html = view()
    expect(html).toContain('42')
    expect(html).toContain('Кыргызстан')
    expect(html).toContain('Не подключено')
    expect(html).toContain('PLAY_REPORTS_BUCKET')
    expect(html).toContain('Amplitude refused the keys')
    expect(html).toContain('детский центр бишкек')
    expect(html).toContain('4.3')
  })

  it('names the Google account to invite in Play Console and Search Console', () => {
    expect(view()).toContain('nuroo-api@nuroo-2.iam.gserviceaccount.com')
  })

  it('still tells where the account is when the server could not name it', () => {
    expect(view({ serverAccount: null })).toContain('Cloud Run')
  })

  it('shows a spinner before the first answer and an error with a retry when it fails', () => {
    expect(view({ report: null })).toContain('Загрузка')
    const failed = view({ report: null, error: 'Не удалось загрузить данные' })
    expect(failed).toContain('Не удалось загрузить данные')
    expect(failed).toContain('Повторить')
  })

  it('says when a store has no downloads in the period', () => {
    const html = view({
      report: report({ appStore: { status: 'ok', data: { ...store, total: 0, byCountry: [] } } }),
    })
    expect(html).toContain('За этот период скачиваний нет')
  })
})
