'use client'

import { useState, type ReactNode } from 'react'
import { AlertCircle, FileSpreadsheet, Loader2, RefreshCw } from 'lucide-react'
import { buttonClass } from '@/components/ui/styles'
import { card } from '@/components/b2b/admin/MetricsCharts'
import { OrgsTable, PeopleTable } from '@/components/b2b/admin/PeopleTables'
import type { PeopleReport, PeopleSummary } from '@/components/b2b/admin/peopleTypes'
import { Bars } from '@/components/b2b/admin/AdminBars'
import { PLATFORM_LABEL, STAGE_LABEL, countryName } from '@/lib/b2b/adminPeople'

const PROVIDER_LABEL: Record<string, string> = {
  password: 'Email и пароль',
  google: 'Google',
  apple: 'Apple',
  phone: 'Телефон',
  other: 'Другое',
}
const count = (n: number) => n.toLocaleString('ru-RU')

type Tab = 'geo' | 'orgs' | 'people'
const TABS: { id: Tab; label: string }[] = [
  { id: 'geo', label: 'Страны и устройства' },
  { id: 'orgs', label: 'Организации' },
  { id: 'people', label: 'Люди' },
]

interface Props {
  report: PeopleReport | null
  loading: boolean
  error: string | null
  onRefresh: () => void
  onRetry: () => void
  onDownload: () => void
  downloading: boolean
  downloadError: string | null
}

function Tile({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className={card}>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900">{value}</p>
      {note && <p className="mt-0.5 text-xs text-gray-400">{note}</p>}
    </div>
  )
}

function Geo({ s }: { s: PeopleSummary }) {
  return (
    <div className="space-y-4">
      {s.countryUnknown > 0 && (
        <div className="flex gap-3 rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            У {count(s.countryUnknown)} из {count(s.accounts.total)} аккаунтов страна ещё не
            определена: мы стали записывать её только недавно, а прошлое восстановить нечем. Каждый,
            кто снова откроет приложение или сайт, попадёт в список сам.
          </p>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h2 className="text-base font-semibold text-gray-900">Откуда открывают Nuroo</h2>
          <p className="mb-4 mt-0.5 text-xs text-gray-400">
            По стране, из которой аккаунт заходил в последний раз. Аккаунтов; в скобках — родителей
            и сотрудников.
          </p>
          <Bars
            rows={s.byCountry.map((c) => ({
              key: c.country,
              label: countryName(c.country),
              value: c.accounts,
              note: `${c.parents} / ${c.staff}`,
              muted: c.country === 'unknown',
            }))}
          />
        </section>
        <section className={card}>
          <h2 className="text-base font-semibold text-gray-900">Где находятся центры</h2>
          <p className="mb-4 mt-0.5 text-xs text-gray-400">
            Страна, которую центр сам указал при регистрации.
          </p>
          <Bars
            rows={s.orgsByCountry.map((c) => ({
              key: c.country,
              label: c.country === 'unknown' ? 'Не указана' : c.country,
              value: c.orgs,
              note: c.activated > 0 ? `активных ${c.activated}` : undefined,
              muted: c.country === 'unknown',
            }))}
          />
        </section>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={card}>
          <h2 className="mb-4 text-base font-semibold text-gray-900">Устройства</h2>
          <Bars
            rows={s.byPlatform.map((p) => ({
              key: p.platform,
              label: PLATFORM_LABEL[p.platform],
              value: p.accounts,
              muted: p.platform === 'unknown',
            }))}
          />
        </section>
        <section className={card}>
          <h2 className="mb-4 text-base font-semibold text-gray-900">Как входят</h2>
          <Bars
            rows={s.byProvider.map((p) => ({
              key: p.provider,
              label: PROVIDER_LABEL[p.provider] ?? p.provider,
              value: p.accounts,
            }))}
          />
        </section>
        <section className={card}>
          <h2 className="mb-4 text-base font-semibold text-gray-900">Организации по этапам</h2>
          <Bars
            rows={s.byStage.map((x) => ({
              key: x.stage,
              label: STAGE_LABEL[x.stage],
              value: x.orgs,
            }))}
          />
        </section>
      </div>
    </div>
  )
}

/**
 * Who uses Nuroo: every account and organization, where they come from and how far along
 * they are. The numbers leave out test accounts; the tables can show them, marked.
 */
export function PeopleView({
  report,
  loading,
  error,
  onRefresh,
  onRetry,
  onDownload,
  downloading,
  downloadError,
}: Props) {
  const [tab, setTab] = useState<Tab>('geo')
  const s = report?.summary

  return (
    <div className="w-full space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Люди и организации</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Кто пользуется Nuroo, откуда заходит и как далеко продвинулся. Тестовые не входят в
            цифры.
          </p>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full">
          <button
            type="button"
            onClick={onDownload}
            disabled={downloading || !report}
            className={`${buttonClass('primary')} max-sm:flex-1 max-sm:justify-center`}
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            )}
            Всё в Excel
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Обновить данные"
            className="rounded-xl border border-gray-200 bg-white p-2.5 text-gray-500 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </header>

      {downloadError && (
        <p role="alert" className="text-sm text-red-600">
          {downloadError}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-800"
        >
          <p>{error}</p>
          <button type="button" onClick={onRetry} className="mt-2 font-medium underline">
            Повторить
          </button>
        </div>
      )}

      {!report && !error && (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" aria-label="Загрузка" />
        </div>
      )}

      {report && s && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Tile label="Аккаунтов" value={count(s.accounts.total)} />
            <Tile label="Родителей" value={count(s.accounts.parents)} />
            <Tile label="Сотрудников" value={count(s.accounts.staff)} />
            <Tile label="Заходили за 30 дней" value={count(s.accounts.active30)} />
            <Tile label="Организаций" value={count(s.orgs.total)} />
            <Tile label="Платных" value={count(s.orgs.paid)} />
          </div>

          <div role="tablist" aria-label="Разделы" className="flex gap-1 border-b border-gray-200">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium ${
                  tab === t.id
                    ? 'border-primary-600 text-primary-700'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'geo' && <Geo s={s} />}
          {tab === 'orgs' && <OrgsTable rows={report.orgs} />}
          {tab === 'people' && <PeopleTable rows={report.people} />}
        </>
      )}
    </div>
  )
}
