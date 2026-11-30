'use client'

import { ArrowDownRight, ArrowUpRight, ExternalLink, Loader2, Minus, RefreshCw } from 'lucide-react'
import type { OrgHealth, PulseReport } from '@/components/b2b/admin/pulseTypes'

export type PulseDays = 7 | 30

const HEALTH_LABEL: Record<OrgHealth, string> = {
  risk: 'Нужен звонок',
  warning: 'Присмотреться',
  new: 'Новичок',
  healthy: 'Всё хорошо',
}

const HEALTH_STYLE: Record<OrgHealth, { badge: string; dot: string }> = {
  risk: { badge: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  warning: { badge: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-400' },
  new: { badge: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-400' },
  healthy: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
}

const OTHER_TOOLS = [
  {
    name: 'Amplitude',
    hint: 'Поведение в приложении, удержание родителей по дням и неделям',
    href: 'https://app.amplitude.com',
  },
  {
    name: 'Sentry',
    hint: 'Ошибки и падения, доля сессий без падений',
    href: 'https://sentry.io',
  },
  {
    name: 'Google Play Console',
    hint: 'Установки, версии приложения, отзывы (Android)',
    href: 'https://play.google.com/console',
  },
  {
    name: 'App Store Connect',
    hint: 'Установки, TestFlight, отзывы (iPhone)',
    href: 'https://appstoreconnect.apple.com',
  },
]

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'вчера'
  if (days < 30) return `${days} дн. назад`
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
}

/** This period's count, with an arrow showing whether it beats the previous period. */
function Delta({
  current,
  previous,
  days,
  label = 'за',
}: {
  current: number
  previous: number
  days: number
  label?: string
}) {
  const Icon = current === previous ? Minus : current > previous ? ArrowUpRight : ArrowDownRight
  const tone =
    current === previous
      ? 'text-gray-400'
      : current > previous
        ? 'text-emerald-600'
        : 'text-red-600'
  return (
    <span
      title={`За предыдущие ${days} дн.: ${previous}`}
      className={`inline-flex items-center gap-0.5 text-xs font-medium ${tone}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      {current > 0 ? `+${current}` : '0'} {label} {days} дн.
    </span>
  )
}

function KpiCard({
  label,
  value,
  note,
}: {
  label: string
  value: string | number
  note: React.ReactNode
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-1 text-3xl font-bold text-gray-900 tabular-nums">{value}</p>
      <div className="mt-1 min-h-[1rem]">{note}</div>
    </div>
  )
}

function FunnelRow({
  label,
  count,
  base,
  previous,
  hint,
}: {
  label: string
  count: number
  base: number
  previous: number | null
  hint?: string
}) {
  const width = base > 0 ? Math.max(2, (count / base) * 100) : 0
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 mb-1">
        <p className="text-sm font-medium text-gray-800">{label}</p>
        <p className="text-sm text-gray-500 tabular-nums">
          <b className="text-gray-900">{count}</b>
          {previous !== null && previous > 0 && (
            <span className="ml-2 text-xs">{percent(count, previous)}% от предыдущего шага</span>
          )}
        </p>
      </div>
      <div className="h-3 rounded-full bg-gray-100 overflow-hidden">
        <div className="h-full rounded-full bg-primary-500" style={{ width: `${width}%` }} />
      </div>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  )
}

interface PulseViewProps {
  days: PulseDays
  onDaysChange: (days: PulseDays) => void
  report: PulseReport | null
  loading: boolean
  error: string | null
  onRefresh: () => void
  onRetry: () => void
}

export function PulseView({
  days,
  onDaysChange,
  report,
  loading,
  error,
  onRefresh,
  onRetry,
}: PulseViewProps) {
  const t = report?.totals
  const funnel = report?.funnel

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Пульс</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Доходят ли организации и родители до пользы. Смотрите раз в неделю.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5"
            role="group"
            aria-label="Период"
          >
            {([7, 30] as const).map((value) => (
              <button
                key={value}
                onClick={() => onDaysChange(value)}
                aria-pressed={days === value}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  days === value ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                {value} дней
              </button>
            ))}
          </div>
          <button
            onClick={onRefresh}
            disabled={loading}
            aria-label="Обновить данные"
            className="p-2 rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{error}</span>
          <button onClick={onRetry} className="font-medium underline">
            Повторить
          </button>
        </div>
      )}

      {!report && loading && (
        <div className="flex items-center justify-center min-h-[30vh]">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      )}

      {report && t && funnel && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
            <KpiCard
              label="Организации"
              value={t.organizations}
              note={
                <Delta
                  current={report.period.newOrganizations}
                  previous={report.previous.newOrganizations}
                  days={days}
                />
              }
            />
            <KpiCard
              label="Публиковали за 7 дней"
              value={t.activeOrganizations}
              note={<span className="text-xs text-gray-400">из {t.organizations} организаций</span>}
            />
            <KpiCard
              label="Дети"
              value={t.children}
              note={
                <Delta
                  current={report.period.newChildren}
                  previous={report.previous.newChildren}
                  days={days}
                />
              }
            />
            <KpiCard
              label="Родители подключены"
              value={t.connectedParents}
              note={
                <span className="text-xs text-gray-400">
                  {percent(t.connectedParents, t.children)}% детей
                </span>
              }
            />
            <KpiCard
              label="Приглашения приняты"
              value={`${percent(t.invitesClaimed, t.invitesSent)}%`}
              note={
                <Delta
                  current={report.period.invitesClaimed}
                  previous={report.previous.invitesClaimed}
                  days={days}
                  label="принято за"
                />
              }
            />
          </div>

          <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 mb-6">
            <h2 className="font-semibold text-gray-900">Путь родителя за {days} дней</h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-4">
              Приглашения, созданные за период, и как далеко они дошли. Здесь вы видите, где
              теряются родители.
            </p>
            {funnel.created === 0 ? (
              <p className="text-sm text-gray-500 py-4">
                За этот период приглашений не создавали — воронку строить не из чего.
              </p>
            ) : (
              <div className="space-y-4">
                <FunnelRow
                  label="Приглашение отправлено"
                  count={funnel.created}
                  base={funnel.created}
                  previous={null}
                />
                <FunnelRow
                  label="Родитель открыл ссылку"
                  count={funnel.opened}
                  base={funnel.created}
                  previous={funnel.created}
                  hint="Страница приглашения на сайте или в приложении. Учёт ведётся с этого выпуска; принявшие приглашение считаются открывшими всегда."
                />
                <FunnelRow
                  label="Ребёнок подключён к родителю"
                  count={funnel.claimed}
                  base={funnel.created}
                  previous={funnel.opened}
                  hint={
                    funnel.pendingReview > 0
                      ? `Ещё ${funnel.pendingReview} ждут подтверждения организацией`
                      : undefined
                  }
                />
              </div>
            )}
          </section>

          <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 mb-6">
            <h2 className="font-semibold text-gray-900">Ссылка для родительского чата</h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-3">
              Одна ссылка в WhatsApp-группе вместо личных приглашений. Родители подключаются сами.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-gray-50 px-4 py-3">
                <p className="text-2xl font-bold text-gray-900 tabular-nums">
                  {report.period.parentsJoinedByLink}
                </p>
                <p className="text-xs text-gray-500">
                  родителей подключилось за {days} дн. (прошлые {days} дн.:{' '}
                  {report.previous.parentsJoinedByLink})
                </p>
              </div>
              <div
                className={`rounded-lg px-4 py-3 ${t.waitingRequests > 0 ? 'bg-amber-50' : 'bg-gray-50'}`}
              >
                <p className="text-2xl font-bold text-gray-900 tabular-nums">{t.waitingRequests}</p>
                <p className="text-xs text-gray-500">заявок ждут решения организации</p>
              </div>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-gray-100 shadow-sm mb-6 overflow-hidden">
            <div className="p-5 pb-3">
              <h2 className="font-semibold text-gray-900">Организации</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Сначала те, кому нужно позвонить. Состояние считается по простым правилам: нет
                детей, нет подключённых родителей, нет публикаций.
              </p>
            </div>
            {report.orgs.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-gray-500">Организаций пока нет.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="text-left font-medium px-5 py-2">Организация</th>
                      <th className="text-right font-medium px-3 py-2">Дети</th>
                      <th className="text-right font-medium px-3 py-2">Подключено</th>
                      <th className="text-right font-medium px-3 py-2">Приглашения</th>
                      <th className="text-left font-medium px-3 py-2 whitespace-nowrap">
                        Последняя публикация
                      </th>
                      <th className="text-left font-medium px-5 py-2">Состояние</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {report.orgs.map((org) => (
                      <tr key={org.orgId}>
                        <td className="px-5 py-3 font-medium text-gray-900">{org.name}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{org.children}</td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                          {org.connectedParents} из {org.children}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                          {org.invitesClaimed} из {org.invitesSent}
                        </td>
                        <td className="px-3 py-3 text-gray-600 whitespace-nowrap">
                          {formatDate(org.lastPostAt)}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ring-1 whitespace-nowrap ${HEALTH_STYLE[org.health].badge}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${HEALTH_STYLE[org.health].dot}`}
                            />
                            {HEALTH_LABEL[org.health]}
                          </span>
                          <p className="text-xs text-gray-500 mt-0.5">{org.reason}</p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <h2 className="font-semibold text-gray-900">Что смотреть ещё</h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-3">
              Это не дублируется здесь: другие инструменты отвечают на другие вопросы.
            </p>
            <ul className="grid sm:grid-cols-2 gap-2">
              {OTHER_TOOLS.map((tool) => (
                <li key={tool.name}>
                  <a
                    href={tool.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-3 rounded-lg border border-gray-100 px-3 py-2.5 hover:bg-gray-50"
                  >
                    <span>
                      <span className="block text-sm font-medium text-gray-900">{tool.name}</span>
                      <span className="block text-xs text-gray-500">{tool.hint}</span>
                    </span>
                    <ExternalLink className="w-4 h-4 text-gray-300 shrink-0 mt-0.5" />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <p className="mt-4 text-xs text-gray-400">
            Обновлено{' '}
            {new Date(report.generatedAt).toLocaleTimeString('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
            })}
            . Данные кэшируются на 5 минут.
          </p>
        </>
      )}
    </div>
  )
}
