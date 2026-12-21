'use client'

import type { ReactNode } from 'react'
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react'
import { card } from '@/components/b2b/admin/MetricsCharts'
import { Bars } from '@/components/b2b/admin/AdminBars'
import { PeriodPicker, type PeriodChoice } from '@/components/b2b/admin/PeriodPicker'
import type { DayRange } from '@/components/b2b/admin/metricsTypes'
import type {
  SearchRow,
  SourceResult,
  SourcesReport,
  StoreDownloads,
  WebTraffic,
  SearchTraffic,
} from '@/components/b2b/admin/sourcesTypes'
import { countryName } from '@/lib/b2b/adminPeople'

const count = (n: number) => n.toLocaleString('ru-RU')
const shortDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

interface Props {
  choice: PeriodChoice
  range: DayRange
  onPeriodChange: (choice: PeriodChoice, range: DayRange) => void
  report: SourcesReport | null
  /** the Google account the server acts as: the one to invite to Play Console and Search Console */
  serverAccount: string | null
  loading: boolean
  error: string | null
  onRefresh: () => void
  onRetry: () => void
}

function Setup({ steps, missing }: { steps: ReactNode[]; missing: string[] }) {
  return (
    <div className="space-y-3 text-sm text-gray-600">
      <p className="font-medium text-gray-800">Не подключено</p>
      <ol className="list-decimal space-y-1.5 pl-5">
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {missing.length > 0 && (
        <p className="text-xs text-gray-400">
          Нужные настройки сервера:{' '}
          {missing.map((m) => (
            <code key={m} className="mr-1.5 rounded bg-gray-100 px-1.5 py-0.5">
              {m}
            </code>
          ))}
        </p>
      )}
    </div>
  )
}

function Source<T>({
  title,
  hint,
  result,
  steps,
  children,
}: {
  title: string
  hint: string
  result: SourceResult<T>
  steps: ReactNode[]
  children: (data: T) => ReactNode
}) {
  return (
    <section className={card}>
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      <p className="mb-4 mt-0.5 text-xs text-gray-400">{hint}</p>
      {result.status === 'ok' && children(result.data)}
      {result.status === 'not_configured' && <Setup steps={steps} missing={result.missing} />}
      {result.status === 'error' && (
        <div role="alert" className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{result.message}</p>
        </div>
      )}
    </section>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-xs text-gray-400">{children}</p>
}

function Total({ value, label }: { value: number; label: string }) {
  return (
    <p className="mb-4">
      <span className="text-3xl font-bold tabular-nums text-gray-900">{count(value)}</span>
      <span className="ml-2 text-sm text-gray-500">{label}</span>
    </p>
  )
}

function Store({ d }: { d: StoreDownloads }) {
  return (
    <>
      <Total value={d.total} label={`скачиваний, ${shortDay(d.from)} — ${shortDay(d.to)}`} />
      <Bars
        rows={d.byCountry.slice(0, 15).map((c) => ({
          key: c.name,
          label: countryName(c.name),
          value: c.value,
        }))}
        empty="За этот период скачиваний нет"
      />
      {d.note && <Note>{d.note}</Note>}
    </>
  )
}

function Web({ d }: { d: WebTraffic }) {
  return (
    <div className="space-y-5">
      <Total value={d.visitors} label="человек открыли сайт" />
      <div>
        <h3 className="mb-2 text-sm font-medium text-gray-700">Откуда пришли</h3>
        <Bars
          rows={d.byReferrer
            .slice(0, 10)
            .map((r) => ({ key: r.name, label: r.name, value: r.value }))}
          empty="Пока нет данных"
        />
      </div>
      <div>
        <h3 className="mb-2 text-sm font-medium text-gray-700">Страны</h3>
        <Bars
          rows={d.byCountry
            .slice(0, 10)
            .map((r) => ({ key: r.name, label: r.name, value: r.value }))}
          empty="Пока нет данных"
        />
      </div>
      {d.byCampaign.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-gray-700">Метки ссылок (utm_source)</h3>
          <Bars
            rows={d.byCampaign
              .slice(0, 10)
              .map((r) => ({ key: r.name, label: r.name, value: r.value }))}
          />
        </div>
      )}
    </div>
  )
}

function SearchTable({
  title,
  rows,
  label = (n: string) => n,
}: {
  title: string
  rows: SearchRow[]
  label?: (name: string) => string
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-gray-700">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-400">Пока нет данных</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[22rem] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-gray-400">
                <th className="py-1 pr-3 font-semibold">Что</th>
                <th className="px-2 py-1 text-right font-semibold">Клики</th>
                <th className="px-2 py-1 text-right font-semibold">Показы</th>
                <th className="py-1 pl-2 text-right font-semibold">Место</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.slice(0, 10).map((r) => (
                <tr key={r.name}>
                  <td className="max-w-[16rem] truncate py-1.5 pr-3 text-gray-800" title={r.name}>
                    {label(r.name)}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{count(r.clicks)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-gray-500">
                    {count(r.impressions)}
                  </td>
                  <td className="py-1.5 pl-2 text-right tabular-nums text-gray-500">
                    {r.position}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Search({ d }: { d: SearchTraffic }) {
  return (
    <div className="space-y-5">
      <p>
        <span className="text-3xl font-bold tabular-nums text-gray-900">{count(d.clicks)}</span>
        <span className="ml-2 text-sm text-gray-500">
          переходов из Google при {count(d.impressions)} показах, {shortDay(d.from)} —{' '}
          {shortDay(d.to)}
        </span>
      </p>
      <SearchTable title="Что искали" rows={d.queries} />
      <SearchTable title="Страны" rows={d.countries} label={countryName} />
      <SearchTable title="Какие страницы находят" rows={d.pages} />
      {d.note && <Note>{d.note}</Note>}
    </div>
  )
}

/**
 * Where people come from, as the stores and the web tools see it: downloads by country, visitors
 * by the site they came from, and what they searched for. Each source stands alone: one that is
 * not set up says what to do, one that fails says why, and the others still show.
 */
export function SourcesView({
  choice,
  range,
  onPeriodChange,
  report,
  serverAccount,
  loading,
  error,
  onRefresh,
  onRetry,
}: Props) {
  const account = serverAccount ? (
    <code className="rounded bg-gray-100 px-1.5 py-0.5">{serverAccount}</code>
  ) : (
    'сервисный аккаунт, под которым работает сервер (Cloud Run → сервис → Security)'
  )

  return (
    <div className="w-full space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Скачивания и источники</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Скачивания из магазинов по странам, откуда приходят на сайт и что ищут в Google.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Обновить данные"
          className="rounded-xl border border-gray-200 bg-white p-2.5 text-gray-500 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </header>

      <PeriodPicker choice={choice} range={range} onChange={onPeriodChange} />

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

      {report && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Source
            title="App Store"
            hint="Первые скачивания по странам"
            result={report.appStore}
            steps={[
              'App Store Connect → Users and Access → Integrations → Team Keys: создайте ключ с ролью «Sales and Reports» и скачайте файл .p8.',
              'Запишите Issuer ID, Key ID и Vendor Number (он в Payments and Financial Reports).',
              'Добавьте их в настройки сервера и перезапустите его.',
            ]}
          >
            {(d) => <Store d={d} />}
          </Source>
          <Source
            title="Google Play"
            hint="Установки по странам"
            result={report.googlePlay}
            steps={[
              <>
                Play Console → Users and permissions: пригласите {account} с правом «View app
                information» для всех приложений.
              </>,
              'Play Console → Download reports: «Copy Cloud Storage URI», имя хранилища начинается с pubsite_prod_rev_.',
              'Впишите имя хранилища и пакет приложения в настройки сервера.',
            ]}
          >
            {(d) => <Store d={d} />}
          </Source>
          <Source
            title="Сайт"
            hint="Откуда приходят посетители, по данным Amplitude"
            result={report.web}
            steps={[
              'Amplitude → Settings → Projects → ваш проект: скопируйте API Key и Secret Key.',
              'Добавьте их в настройки сервера. Если проект в Европе, укажите регион EU.',
            ]}
          >
            {(d) => <Web d={d} />}
          </Source>
          <Source
            title="Google Search Console"
            hint="Что ищут в Google перед тем, как зайти на сайт"
            result={report.searchConsole}
            steps={[
              <>
                Search Console → Settings → Users and permissions: добавьте {account} с правом
                чтения.
              </>,
              'Впишите имя сайта в настройки сервера, например sc-domain:usenuroo.com.',
            ]}
          >
            {(d) => <Search d={d} />}
          </Source>
        </div>
      )}
    </div>
  )
}
