'use client'

import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import {
  Baby,
  CalendarHeart,
  GraduationCap,
  Megaphone,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { QuickAction, QuickActionId } from '@/lib/b2b/dashboardRules'

// Each action has its own colour, so a person finds it by colour before reading.
const LOOK: Record<
  QuickActionId,
  { icon: LucideIcon; label: string; circle: string; icon_: string }
> = {
  post: { icon: Megaphone, label: 'qaPost', circle: 'bg-primary-100', icon_: 'text-primary-600' },
  child: { icon: Baby, label: 'qaChild', circle: 'bg-sky-100', icon_: 'text-sky-600' },
  invite: { icon: UserPlus, label: 'qaInvite', circle: 'bg-violet-100', icon_: 'text-violet-600' },
  group: { icon: Users, label: 'qaGroup', circle: 'bg-amber-100', icon_: 'text-amber-600' },
  course: { icon: GraduationCap, label: 'qaCourse', circle: 'bg-rose-100', icon_: 'text-rose-600' },
  event: {
    icon: CalendarHeart,
    label: 'qaEvent',
    circle: 'bg-emerald-100',
    icon_: 'text-emerald-600',
  },
}

/** Big, colourful buttons for the things people come to do: one tap each. */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  const t = useTranslations('b2b.pages.dashboard')
  return (
    <nav
      aria-label={t('qaLabel')}
      className={`grid gap-3 ${actions.length > 4 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}
    >
      {actions.map((action) => {
        const look = LOOK[action.id]
        const Icon = look.icon
        return (
          <Link
            key={action.id}
            href={action.href}
            className="group flex min-h-[116px] flex-col items-center justify-start gap-2.5 rounded-2xl border border-gray-100 bg-white px-3 pb-3 pt-5 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
          >
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-2xl ${look.circle} transition-transform group-hover:scale-110`}
            >
              <Icon className={`h-6 w-6 ${look.icon_}`} aria-hidden="true" />
            </span>
            <span className="text-[13px] font-semibold leading-tight text-gray-800 text-balance">
              {t(look.label)}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
