'use client'

import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import {
  ArrowRight,
  CalendarCheck2,
  HeartHandshake,
  Megaphone,
  PartyPopper,
  Rocket,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import type { AttentionId, HeroState, StepId } from '@/lib/b2b/dashboardRules'

const ATTENTION_TEXT: Record<AttentionId, string> = {
  joinRequests: 'attJoinRequests',
  unreadReplies: 'attUnreadReplies',
  notInvited: 'attNotInvited',
  waitingActivation: 'attWaiting',
  inactive: 'attInactive',
  completion: 'attCompletion',
}

const STEP_TEXT: Record<StepId, string> = {
  children: 'stepChildren',
  invite: 'stepInvite',
  post: 'stepPost',
  team: 'stepTeam',
}

const TONES = {
  urgent: { icon: Sparkles, bar: 'bg-rose-400', ring: 'from-rose-50 via-white to-primary-50' },
  setup: { icon: Rocket, bar: 'bg-primary-500', ring: 'from-primary-50 via-white to-sky-50' },
  attention: {
    icon: CalendarCheck2,
    bar: 'bg-amber-400',
    ring: 'from-amber-50 via-white to-primary-50',
  },
  calm: {
    icon: PartyPopper,
    bar: 'bg-emerald-400',
    ring: 'from-emerald-50 via-white to-primary-50',
  },
} satisfies Record<HeroState['kind'], { icon: LucideIcon; bar: string; ring: string }>

/** A little floating card for the picture on the right. */
function Chip({
  icon: Icon,
  className,
  tint,
}: {
  icon: LucideIcon
  className: string
  tint: string
}) {
  return (
    <span
      aria-hidden="true"
      className={`absolute flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-lg shadow-primary-900/10 ring-1 ring-black/5 ${className}`}
    >
      <Icon className={`h-7 w-7 ${tint}`} />
    </span>
  )
}

/**
 * The first thing on the page, in plain words: what is going on and the one thing to do
 * about it. Warm, big, and with a single button.
 */
export function Hero({ state, postHref }: { state: HeroState; postHref: string }) {
  const t = useTranslations('b2b.pages.dashboard')
  const tone = TONES[state.kind]

  let title: string
  let detail: string
  let href: string
  let cta: string
  let progress: number | null = null

  switch (state.kind) {
    case 'urgent':
    case 'attention':
      title = t('heroAttentionTitle', { count: state.count })
      detail = t(ATTENTION_TEXT[state.first.id])
      href = state.first.href
      cta = t('heroAttentionCta')
      break
    case 'setup':
      title = t('heroSetupTitle')
      detail = t('heroSetupDetail', { step: t(STEP_TEXT[state.next.id]) })
      href = state.next.href
      cta = t('heroSetupCta')
      progress = Math.round((state.done / state.total) * 100)
      break
    default:
      title = t('heroCalmTitle')
      detail =
        state.connected > 0
          ? t('heroCalmDetail', { connected: state.connected, active: state.activeThisWeek })
          : t('heroCalmDetailEmpty')
      href = postHref
      cta = t('heroCalmCta')
  }

  return (
    <section
      aria-labelledby="hero-title"
      className={`relative overflow-hidden rounded-3xl border border-white bg-gradient-to-br ${tone.ring} p-6 shadow-sm ring-1 ring-primary-100 sm:p-8`}
    >
      <div className="relative z-10 max-w-md">
        <h2
          id="hero-title"
          className="text-2xl font-bold leading-tight text-gray-900 text-balance sm:text-[28px]"
        >
          {title}
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-gray-600">{detail}</p>

        {progress !== null && (
          <div className="mt-4 max-w-xs">
            <div
              className="h-2.5 overflow-hidden rounded-full bg-white/80 ring-1 ring-black/5"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              aria-label={t('gettingStartedTitle')}
            >
              <div
                className={`h-full rounded-full ${tone.bar} transition-[width] duration-500`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <Link
          href={href}
          className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-primary-600 px-6 py-3 text-[15px] font-semibold text-white shadow-md shadow-primary-600/25 transition-all hover:-translate-y-0.5 hover:bg-primary-700 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
        >
          {cta}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* the picture: soft shapes and a few floating cards */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[42%] sm:block"
      >
        <span className="absolute -right-10 -top-10 h-56 w-56 rounded-full bg-primary-200/50" />
        <span className="absolute -bottom-12 right-16 h-44 w-44 rounded-full bg-sky-200/40" />
        <span className="absolute right-40 top-6 h-16 w-16 rounded-full bg-amber-200/60" />
        <Chip icon={tone.icon} className="right-14 top-10 rotate-6" tint="text-primary-600" />
        <Chip icon={HeartHandshake} className="right-40 top-28 -rotate-6" tint="text-rose-500" />
        <Chip icon={Megaphone} className="bottom-6 right-12 rotate-3" tint="text-amber-500" />
      </div>
    </section>
  )
}
