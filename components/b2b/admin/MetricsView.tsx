'use client'

import type { ReactNode } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  FileSpreadsheet,
  Loader2,
  Minus,
  RefreshCw,
} from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { buttonClass } from '@/components/ui/Button'
import { formatMoney } from '@/lib/b2b/expenseForm'
import { bucketFor, daysIn, groupDays } from '@/lib/b2b/adminMetrics'
import { PeriodPicker, type PeriodChoice } from '@/components/b2b/admin/PeriodPicker'
import { MetricsSegments } from '@/components/b2b/admin/MetricsSegments'
import {
  RetentionTable,
  StackedBars,
  WeeklyTable,
  bucketLabel,
  card,
} from '@/components/b2b/admin/MetricsCharts'
import type {
  DayRange,
  MetricsReport,
  OrgOption,
  Provider,
  RevenueReport,
  TestConfig,
} from '@/components/b2b/admin/metricsTypes'

const PROVIDER_LABEL: Record<Provider, string> = {
  password: 'Email и пароль',
  google: 'Google',
  apple: 'Apple',
  phone: 'Телефон',
  other: 'Другое',
}

const money = (value: number, currency: string) => formatMoney(value, 'ru-RU', currency)
const count = (n: number) => n.toLocaleString('ru-RU')
const shortDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

/** Change on the previous period of the same length; only the old value when it was zero. */
function Change({ pct, previous }: { pct: number | null; previous: string }) {
  const Icon = pct === null || pct === 0 ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight
  const tone =
    pct === null || pct === 0 ? 'text-gray-400' : pct > 0 ? 'text-emerald-600' : 'text-red-600'
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${tone}`}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {pct !== null && `${pct > 0 ? '+' : ''}${pct}%`}
      <span className="font-normal text-gray-400">
        {pct !== null && '· '}было {previous}
      </span>
    </span>
  )
}

function Opened({ n }: { n: number }) {
  return <span className="text-xs text-gray-400">заходили {count(n)}</span>
}

function Kpi({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-1 break-words text-xl font-bold tabular-nums text-gray-900 sm:text-[28px]">
        {value}
      </p>
      {note && <div className="mt-1">{note}</div>}
    </div>
  )
}

function SectionTitle({
  title,
  hint,
  action,
}: {
  title: string
  hint?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-gray-400">{hint}</p>}
      </div>
      {action}
    </div>
  )
}

const grid = 'grid grid-cols-2 gap-3 lg:grid-cols-4'

interface Props {
  choice: PeriodChoice
  range: DayRange
  onPeriodChange: (choice: PeriodChoice, range: DayRange) => void
  metrics: MetricsReport | null
  revenue: RevenueReport | null
  /** Organizations to mark as test. */
  orgs: OrgOption[]
  onSaveTests: (config: TestConfig) => Promise<void>
  loading: boolean
  error: string | null
  onRefresh: () => void
  onRetry: () => void
  onDownload: () => void
  downloading: boolean
  downloadError: string | null
}

/**
 * The founder's numbers for any period: money, who is who, growth, activity, retention.
 * Everything on the page goes into the Excel report for the same period. "Active" means a
 * useful action, never only opening the app; test accounts are left out of every number.
 */
export function MetricsView({
  choice,
  range,
  onPeriodChange,
  metrics: m,
  revenue,
  orgs,
  onSaveTests,
  loading,
  error,
  onRefresh,
  onRetry,
  onDownload,
  downloading,
  downloadError,
}: Props) {
  const bucket = bucketFor(daysIn(range))
  const per = bucket === 'day' ? 'день' : bucket === 'week' ? 'неделю' : 'месяц'
  const signupBars = m
    ? groupDays(m.byDay, ['parents', 'staff'], bucket).map((g) => ({
        key: g.key,
        label: bucketLabel(g.key, bucket),
        values: [g.parents, g.staff],
      }))
    : []
  // People active on several days of a week are not several people: show the daily average.
  const activityBars = m
    ? groupDays(
        m.byDay.filter((d) => d.day <= m.today),
        ['activeParents', 'activeStaff'],
        bucket
      ).map((g) => ({
        key: g.key,
        label: bucketLabel(g.key, bucket),
        values: [g.activeParents / g.days, g.activeStaff / g.days].map(
          (v) => Math.round(v * 10) / 10
        ),
      }))
    : []
  const totals = revenue?.totals ?? []
  const main = totals[0]

  return (
    <div className="w-full space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Метрики</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Деньги, рост и активность за выбранный период. Сравнение — с таким же периодом до него.
          </p>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full">
          <button
            type="button"
            onClick={onDownload}
            disabled={downloading || !m}
            className={`${buttonClass('primary')} max-sm:flex-1 max-sm:justify-center`}
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            )}
            Отчёт в Excel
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

      <PeriodPicker choice={choice} range={range} onChange={onPeriodChange} />
      {m && (
        <p className="-mt-3 text-xs text-gray-400">
          {shortDay(m.range.from)} — {shortDay(m.range.to)} · сравнение с{' '}
          {shortDay(m.previous.from)} — {shortDay(m.previous.to)}
        </p>
      )}
      {downloadError && (
        <p role="alert" className="text-sm text-red-700">
          Не удалось скачать отчёт: {downloadError}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}{' '}
          <button type="button" onClick={onRetry} className="font-semibold underline">
            Повторить
          </button>
        </div>
      )}

      {!m && !error && (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" aria-label="Загрузка" />
        </div>
      )}

      {m && (
        <div className={`space-y-8 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <section className="space-y-3">
            <SectionTitle
              title="Деньги"
              hint="Finik — автоматически, наличные и переводы — записанные вручную."
              action={
                <Link
                  href="/b2b/admin/revenue"
                  className="text-sm font-semibold text-primary-700 hover:underline"
                >
                  Все поступления →
                </Link>
              }
            />
            {main ? (
              totals.map((t) => (
                <div key={t.currency} className={grid}>
                  <Kpi
                    label={`Получено за период, ${t.currency}`}
                    value={money(t.received, t.currency)}
                    note={
                      <Change pct={t.growthPct} previous={money(t.previousReceived, t.currency)} />
                    }
                  />
                  <Kpi
                    label="MRR — доход этого месяца"
                    value={money(t.mrr, t.currency)}
                    note={
                      <span className="text-xs text-gray-400">ARR {money(t.arr, t.currency)}</span>
                    }
                  />
                  <Kpi
                    label="Платящих организаций"
                    value={count(t.payingOrgs)}
                    note={
                      <span className="text-xs text-gray-400">
                        в среднем {t.arpa === null ? '—' : money(t.arpa, t.currency)} в месяц
                      </span>
                    }
                  />
                  <Kpi label="Получено за всё время" value={money(t.allTime, t.currency)} />
                </div>
              ))
            ) : (
              <div className={`${card} text-sm text-gray-500`}>
                Поступлений пока нет.{' '}
                <Link
                  href="/b2b/admin/revenue"
                  className="font-semibold text-primary-700 hover:underline"
                >
                  Записать первое
                </Link>
              </div>
            )}
          </section>

          <MetricsSegments metrics={m} orgs={orgs} onSaveTests={onSaveTests} />

          <section className="space-y-3">
            <SectionTitle
              title="Рост за период"
              hint="Активный — совершил полезное действие: родитель выполнил задание, ответил центру, спросил ассистента, записался; сотрудник добавил ребёнка, заметку, задание, пост, посещаемость или оплату."
            />
            <div className={grid}>
              <Kpi
                label="Регистрации"
                value={count(m.signups.total)}
                note={
                  <Change pct={m.signups.growthPct} previous={count(m.signups.previousTotal)} />
                }
              />
              <Kpi
                label="Новые организации"
                value={count(m.newOrgs.count)}
                note={<Change pct={m.newOrgs.growthPct} previous={count(m.newOrgs.previous)} />}
              />
              <Kpi
                label="Активные родители"
                value={count(m.activeParents.count)}
                note={
                  <Change
                    pct={m.activeParents.growthPct}
                    previous={count(m.activeParents.previous)}
                  />
                }
              />
              <Kpi
                label="Активные сотрудники"
                value={count(m.activeStaff.count)}
                note={
                  <Change pct={m.activeStaff.growthPct} previous={count(m.activeStaff.previous)} />
                }
              />
            </div>
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              <StackedBars
                title="Регистрации"
                hint={`Новые аккаунты за ${per}`}
                series={[
                  { label: 'Родители', color: 'bg-primary-500' },
                  { label: 'Сотрудники', color: 'bg-amber-400' },
                ]}
                bars={signupBars}
              />
              <StackedBars
                title="Активность"
                hint={
                  bucket === 'day'
                    ? 'Сколько человек совершили полезное действие в этот день'
                    : `Сколько человек совершили полезное действие, в среднем за день (по ${bucket === 'week' ? 'неделям' : 'месяцам'})`
                }
                series={[
                  { label: 'Родители', color: 'bg-primary-500' },
                  { label: 'Сотрудники', color: 'bg-amber-400' },
                ]}
                bars={activityBars}
                format={(n) => (Number.isInteger(n) ? String(n) : n.toFixed(1))}
              />
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle
              title="Активны сейчас"
              hint="Совершили полезное действие. Ниже серым — сколько просто заходили в приложение или веб."
            />
            <div className={grid}>
              <Kpi
                label="Сегодня (DAU)"
                value={count(m.activeNow.dau)}
                note={<Opened n={m.openedNow.dau} />}
              />
              <Kpi
                label="За 7 дней (WAU)"
                value={count(m.activeNow.wau)}
                note={<Opened n={m.openedNow.wau} />}
              />
              <Kpi
                label="За 30 дней (MAU)"
                value={count(m.activeNow.mau)}
                note={<Opened n={m.openedNow.mau} />}
              />
              <Kpi
                label="DAU / MAU"
                value={m.activeNow.stickinessPct === null ? '—' : `${m.activeNow.stickinessPct}%`}
                note={<span className="text-xs text-gray-400">как часто возвращаются</span>}
              />
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle title="База целиком" hint="Без тестовых аккаунтов и организаций." />
            <div className={grid}>
              <Kpi
                label="Аккаунтов"
                value={count(m.totals.users)}
                note={
                  <span className="text-xs text-gray-400">
                    {count(m.totals.parents)} родителей · {count(m.totals.staff)} сотрудников
                  </span>
                }
              />
              <Kpi
                label="Организаций с владельцем"
                value={count(m.totals.orgs)}
                note={
                  <span className="text-xs text-gray-400">
                    {count(m.totals.paidOrgs)} на платном плане
                  </span>
                }
              />
              <Kpi
                label="Детей в организациях"
                value={count(m.totals.childrenInOrgs)}
                note={<span className="text-xs text-gray-400">без демо-данных</span>}
              />
              <Kpi
                label="Тестовых аккаунтов"
                value={count(m.segments.testAccounts.length)}
                note={
                  <span className="text-xs text-gray-400">
                    и организаций: {count(m.segments.testOrgs.length)} · не в цифрах
                  </span>
                }
              />
            </div>
            <div className={card}>
              <h2 className="text-base font-bold text-gray-900">Как регистрируются</h2>
              <p className="mt-0.5 text-xs text-gray-500">Регистрации за период по способу входа</p>
              <ul className="mt-3 space-y-2.5">
                {(Object.keys(PROVIDER_LABEL) as Provider[]).map((p) => {
                  const n = m.signups.byProvider[p]
                  const share = m.signups.total > 0 ? Math.round((n / m.signups.total) * 100) : 0
                  return (
                    <li
                      key={p}
                      className="grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-3 text-sm"
                    >
                      <span className="text-gray-700">{PROVIDER_LABEL[p]}</span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-gray-100">
                        <span
                          className="block h-full rounded-full bg-primary-500"
                          style={{ width: `${share}%` }}
                        />
                      </span>
                      <span className="text-right tabular-nums text-gray-900">
                        {n} <span className="text-xs text-gray-400">{share}%</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>

          <WeeklyTable weeks={m.weekly} />
          <RetentionTable cohorts={m.retention} />

          <p className="text-xs leading-relaxed text-gray-400">
            Откуда цифры: аккаунты и последний вход — Firebase Auth. Полезные действия сотрудников и
            родителей записывает сервер с декабря 2026; раньше — только выполненные родителями
            задания, поэтому активность сотрудников до декабря 2026 не видна. Дни считаются по
            времени Бишкека. Обновлено{' '}
            {new Date(m.generatedAt).toLocaleString('ru-RU', {
              dateStyle: 'short',
              timeStyle: 'short',
            })}
            .
          </p>
        </div>
      )}
    </div>
  )
}
