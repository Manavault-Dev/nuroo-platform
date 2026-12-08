'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { CalendarDays, ChevronRight, HeartPulse, Stethoscope, Wallet } from 'lucide-react'
import {
  apiClient,
  type BoardRow,
  type ChildAttendance,
  type ChildIntakeForm,
  type ChildPlacement,
  type Diagnostic,
  type JournalEntry,
} from '@/lib/b2b/api'
import { attendanceRate, countStatuses, daysOfMonth } from '@/lib/b2b/childProfile'
import { formatMoney } from '@/lib/b2b/expenseForm'
import { formatValue } from './childFormat'
import { PlacementCard } from './PlacementCard'

export type SummaryTarget = 'development' | 'attendance' | 'finance' | 'intake'

interface Props {
  orgId: string
  childId: string
  isAdmin: boolean
  placement: { placement: ChildPlacement | null; failed: boolean; reload: () => void }
  onOpen: (tab: SummaryTarget) => void
}

/** undefined: still loading; null: could not be read */
interface Loaded {
  intake: ChildIntakeForm | null | undefined
  diagnostics: Diagnostic[] | null
  journal: JournalEntry[] | null
  attendance: ChildAttendance | null
  /** null for a non-administrator too: they do not see money */
  finance: { row: BoardRow | null } | null
}

const settled = <T,>(r: PromiseSettledResult<T>): T | null =>
  r.status === 'fulfilled' ? r.value : null

/**
 * The first screen of a child: where they are, and one short line from every part of the profile,
 * each with a way into the whole of it. Nothing here is the full record — that lives on its tab.
 */
export function SummaryTab({ orgId, childId, isAdmin, placement, onOpen }: Props) {
  const t = useTranslations('b2b.pages.childProfile')
  const tSum = useTranslations('b2b.pages.childProfile.summary')
  const tDetail = useTranslations('b2b.pages.childDetail')
  const locale = useLocale()
  const [data, setData] = useState<Loaded | null>(null)

  useEffect(() => {
    let alive = true
    setData(null)
    void Promise.allSettled([
      apiClient.getChildIntake(orgId, childId),
      apiClient.getChildDiagnostics(orgId, childId),
      apiClient.getChildJournal(orgId, childId),
      apiClient.getChildAttendance(orgId, childId),
      isAdmin ? apiClient.getPaymentBoard(orgId) : Promise.resolve(null),
    ]).then(([intake, diagnostics, journal, attendance, board]) => {
      if (!alive) return
      const b = settled(board)
      setData({
        // an intake that cannot be read is shown as not filled in: there is nothing to act on
        intake: settled(intake),
        diagnostics: settled(diagnostics),
        journal: settled(journal),
        attendance: settled(attendance),
        finance: b ? { row: b.rows.find((r) => r.childId === childId) ?? null } : null,
      })
    })
    return () => {
      alive = false
    }
  }, [orgId, childId, isAdmin])

  const day = (d: string) =>
    new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
    })
  const money = (v: number) => formatMoney(v, locale)

  return (
    <div className="space-y-6">
      <PlacementCard
        orgId={orgId}
        childId={childId}
        isAdmin={isAdmin}
        placement={placement.placement}
        failed={placement.failed}
        reload={placement.reload}
      />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* what anyone working with the child must know, from the intake */}
          <Card
            icon={<HeartPulse className="h-5 w-5 text-rose-600" aria-hidden="true" />}
            title={tSum('important.title')}
            action={tSum('important.open')}
            onAction={() => onOpen('intake')}
          >
            {!data ? (
              <Skeleton />
            ) : !data.intake ? (
              <p className="text-sm text-gray-500">{tSum('important.noIntake')}</p>
            ) : (
              <ImportantFacts intake={data.intake} t={tDetail} empty={tSum('important.none')} />
            )}
          </Card>

          <Card
            icon={<Stethoscope className="h-5 w-5 text-violet-600" aria-hidden="true" />}
            title={t('tabs.development')}
            action={tSum('open')}
            onAction={() => onOpen('development')}
          >
            {!data ? (
              <Skeleton />
            ) : !data.diagnostics || !data.journal ? (
              <p className="text-sm text-red-700">{t('failed')}</p>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className={LABEL}>{tSum('development.lastDiagnostic')}</p>
                  {data.diagnostics[0] ? (
                    <div className="mt-1.5">
                      <p className="text-sm font-semibold text-gray-900">
                        {data.diagnostics[0].area}
                        <span className="ml-2 font-normal text-gray-400">
                          {day(data.diagnostics[0].date)}
                        </span>
                      </p>
                      {data.diagnostics[0].conclusion && (
                        <p className="mt-1 line-clamp-2 text-sm text-gray-600">
                          {data.diagnostics[0].conclusion}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-sm text-gray-400">
                      {t('development.diagnostics.empty')}
                    </p>
                  )}
                </div>
                <div>
                  <p className={LABEL}>{tSum('development.lastJournal')}</p>
                  {data.journal.length === 0 ? (
                    <p className="mt-1.5 text-sm text-gray-400">{t('development.journal.empty')}</p>
                  ) : (
                    <ul className="mt-1.5 divide-y divide-gray-100">
                      {data.journal.slice(0, 3).map((e) => (
                        <li key={e.id} className="flex items-center gap-3 py-2">
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                              e.type === 'achievement'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {e.type === 'event' && e.kind
                              ? t(`development.journal.kinds.${e.kind}`)
                              : t(`development.journal.filter.${e.type}`)}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm text-gray-800">
                            {e.title}
                          </span>
                          <span className="shrink-0 text-xs text-gray-400">{day(e.date)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card
            icon={<CalendarDays className="h-5 w-5 text-sky-600" aria-hidden="true" />}
            title={t('tabs.attendance')}
            action={tSum('open')}
            onAction={() => onOpen('attendance')}
          >
            {!data ? (
              <Skeleton />
            ) : !data.attendance ? (
              <p className="text-sm text-red-700">{t('failed')}</p>
            ) : (
              <AttendanceFacts attendance={data.attendance} day={day} />
            )}
          </Card>

          {isAdmin && (
            <Card
              icon={<Wallet className="h-5 w-5 text-emerald-600" aria-hidden="true" />}
              title={t('tabs.finance')}
              action={tSum('open')}
              onAction={() => onOpen('finance')}
            >
              {!data ? (
                <Skeleton />
              ) : !data.finance ? (
                <p className="text-sm text-red-700">{t('failed')}</p>
              ) : (
                <dl className="space-y-3">
                  <Fact
                    label={t('finance.plan')}
                    value={
                      data.finance.row?.plan
                        ? `${money(data.finance.row.plan.amount)} · ${t('finance.planDue', { day: data.finance.row.plan.dueDay })}`
                        : t('finance.noPlan')
                    }
                    muted={!data.finance.row?.plan}
                  />
                  <Fact
                    label={t('finance.owed')}
                    value={
                      data.finance.row && data.finance.row.debt.total > 0
                        ? money(data.finance.row.debt.total)
                        : t('finance.noDebt')
                    }
                    tone={data.finance.row && data.finance.row.debt.overdue > 0 ? 'bad' : undefined}
                  />
                  {data.finance.row && data.finance.row.debt.overdue > 0 && (
                    <p className="text-xs font-semibold text-rose-700">
                      {tSum('finance.overdue', { amount: money(data.finance.row.debt.overdue) })}
                    </p>
                  )}
                </dl>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

const LABEL = 'text-xs font-semibold uppercase tracking-wide text-gray-400'

function Card({
  icon,
  title,
  action,
  onAction,
  children,
}: {
  icon: React.ReactNode
  title: string
  action: string
  onAction: () => void
  children: React.ReactNode
}) {
  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        {icon}
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        <button
          type="button"
          onClick={onAction}
          className="ml-auto inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-semibold text-primary-600 hover:bg-primary-50"
        >
          {action}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      {children}
    </section>
  )
}

function Fact({
  label,
  value,
  muted,
  tone,
}: {
  label: string
  value: string
  muted?: boolean
  tone?: 'bad'
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd
        className={`text-right text-sm font-semibold tabular-nums ${
          tone === 'bad' ? 'text-rose-700' : muted ? 'text-gray-400' : 'text-gray-900'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

function Skeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      <div className="h-3 w-2/3 animate-pulse rounded bg-gray-100" />
      <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100" />
    </div>
  )
}

/** Only what changes how one works with the child: the concern, health, medicines. */
function ImportantFacts({
  intake,
  t,
  empty,
}: {
  intake: ChildIntakeForm
  t: ReturnType<typeof useTranslations>
  empty: string
}) {
  const health = [
    formatValue(intake.healthConditions, t),
    intake.healthConditionsOther || null,
  ].filter(Boolean)
  const rows = [
    { label: t('intake.mainConcerns'), value: formatValue(intake.mainConcerns, t) },
    { label: t('intake.healthConditions'), value: health.join(', ') || null },
    { label: t('intake.longTermMedications'), value: formatValue(intake.longTermMedications, t) },
  ].filter((r) => !!r.value)

  if (rows.length === 0) return <p className="text-sm text-gray-400">{empty}</p>
  return (
    <dl className="divide-y divide-gray-100">
      {rows.map((r) => (
        <div key={r.label} className="grid gap-1 py-2.5 sm:grid-cols-[12rem,1fr] sm:gap-4">
          <dt className="text-sm text-gray-500">{r.label}</dt>
          <dd className="whitespace-pre-wrap break-words text-sm font-medium text-gray-900">
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function AttendanceFacts({
  attendance,
  day,
}: {
  attendance: ChildAttendance
  day: (d: string) => string
}) {
  const t = useTranslations('b2b.pages.childProfile')
  const tSum = useTranslations('b2b.pages.childProfile.summary')
  // the same words the attendance page uses for time away
  const tBoard = useTranslations('b2b.pages.attendance')
  const month = new Date().toISOString().slice(0, 7)
  const counts = countStatuses(daysOfMonth(attendance.days, month))
  const rate = attendanceRate(counts)
  const away = attendance.vacation
  const today = new Date().toISOString().slice(0, 10)
  const awayNow = !!away && away.from <= today && (away.to === null || today <= away.to)

  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold tabular-nums text-gray-900">
          {rate === null ? '—' : `${rate}%`}
        </span>
        <span className="text-sm text-gray-500">{tSum('attendance.thisMonth')}</span>
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
        <span className="text-emerald-700">
          {t('attendance.month.came', { count: counts.present })}
        </span>
        <span className="text-rose-700">
          {t('attendance.month.absent', { count: counts.absent })}
        </span>
        <span className="text-amber-700">{t('attendance.month.late', { count: counts.late })}</span>
      </p>
      {awayNow && away && (
        <p className="rounded-xl bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-800">
          {away.to
            ? tBoard('status.until', {
                reason: tBoard(`status.reason.${away.reason}`),
                date: day(away.to),
              })
            : tBoard(`status.reason.${away.reason}`)}
        </p>
      )}
    </div>
  )
}
