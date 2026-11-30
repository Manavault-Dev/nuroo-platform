'use client'

import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import {
  ArrowRight,
  Baby,
  Check,
  Megaphone,
  Stethoscope,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import type { GettingStarted as GettingStartedState, StepId } from '@/lib/b2b/dashboardRules'

const ICONS: Record<StepId, { icon: LucideIcon; circle: string; tint: string }> = {
  children: { icon: Baby, circle: 'bg-sky-100', tint: 'text-sky-600' },
  invite: { icon: UserPlus, circle: 'bg-violet-100', tint: 'text-violet-600' },
  post: { icon: Megaphone, circle: 'bg-primary-100', tint: 'text-primary-600' },
  team: { icon: Stethoscope, circle: 'bg-amber-100', tint: 'text-amber-600' },
}

const TEXT: Record<StepId, { title: string; detail: string }> = {
  children: { title: 'stepChildren', detail: 'stepChildrenDetail' },
  invite: { title: 'stepInvite', detail: 'stepInviteDetail' },
  post: { title: 'stepPost', detail: 'stepPostDetail' },
  team: { title: 'stepTeam', detail: 'stepTeamDetail' },
}

/**
 * A short list for a new organization: what to do first, in order, with a bar showing how
 * far along it is. The first step still to do is the one to press. Disappears when done.
 */
export function GettingStarted({ state }: { state: GettingStartedState }) {
  const t = useTranslations('b2b.pages.dashboard')
  const nextId = state.steps.find((s) => !s.done)?.id
  const percent = Math.round((state.done / state.total) * 100)

  return (
    <section
      aria-labelledby="getting-started-title"
      className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="getting-started-title" className="text-base font-bold text-gray-900">
          {t('gettingStartedTitle')}
        </h2>
        <span className="text-sm font-medium text-gray-500 tabular-nums">
          {t('gettingStartedProgress', { done: state.done, total: state.total })}
        </span>
      </div>
      <div
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-gray-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={state.total}
        aria-valuenow={state.done}
        aria-label={t('gettingStartedTitle')}
      >
        <div
          className="h-full rounded-full bg-primary-500 transition-[width] duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>

      <ol className="mt-4 divide-y divide-gray-100">
        {state.steps.map((step) => {
          const text = TEXT[step.id]
          const isNext = step.id === nextId
          return (
            <li key={step.id} className="flex items-center gap-3.5 py-3">
              {step.done ? (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100">
                  <Check className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                </span>
              ) : (
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${ICONS[step.id].circle}`}
                >
                  {(() => {
                    const Icon = ICONS[step.id].icon
                    return <Icon className={`h-5 w-5 ${ICONS[step.id].tint}`} aria-hidden="true" />
                  })()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm font-semibold ${step.done ? 'text-gray-400 line-through' : 'text-gray-900'}`}
                >
                  {t(text.title)}
                </p>
                {!step.done && <p className="mt-0.5 text-xs text-gray-500">{t(text.detail)}</p>}
              </div>
              {step.done ? (
                <span className="sr-only">{t('stepDone')}</span>
              ) : (
                <Link
                  href={step.href}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                    isNext
                      ? 'bg-primary-600 text-white hover:bg-primary-700'
                      : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {t('stepOpen')}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
