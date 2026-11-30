/**
 * The building blocks of the friendly look: soft rounded cards, colourful icon badges,
 * gradient avatars, plain empty states. One place, so every page feels like the same product.
 *
 * Tailwind only sees class names written out in full in files under app/ and components/,
 * so each tone lists its classes here instead of building them from parts.
 */
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export type Tone = 'teal' | 'sky' | 'violet' | 'amber' | 'rose' | 'emerald' | 'gray'

export const TONES: Record<Tone, { circle: string; icon: string; pill: string; bar: string }> = {
  teal: {
    circle: 'bg-primary-100',
    icon: 'text-primary-600',
    pill: 'bg-primary-50 text-primary-700',
    bar: 'bg-primary-400',
  },
  sky: {
    circle: 'bg-sky-100',
    icon: 'text-sky-600',
    pill: 'bg-sky-50 text-sky-700',
    bar: 'bg-sky-400',
  },
  violet: {
    circle: 'bg-violet-100',
    icon: 'text-violet-600',
    pill: 'bg-violet-50 text-violet-700',
    bar: 'bg-violet-400',
  },
  amber: {
    circle: 'bg-amber-100',
    icon: 'text-amber-600',
    pill: 'bg-amber-50 text-amber-700',
    bar: 'bg-amber-400',
  },
  rose: {
    circle: 'bg-rose-100',
    icon: 'text-rose-600',
    pill: 'bg-rose-50 text-rose-700',
    bar: 'bg-rose-400',
  },
  emerald: {
    circle: 'bg-emerald-100',
    icon: 'text-emerald-600',
    pill: 'bg-emerald-50 text-emerald-700',
    bar: 'bg-emerald-400',
  },
  gray: {
    circle: 'bg-gray-100',
    icon: 'text-gray-500',
    pill: 'bg-gray-100 text-gray-600',
    bar: 'bg-gray-300',
  },
}

const SIZES = {
  sm: { box: 'h-9 w-9 rounded-xl', icon: 'h-[18px] w-[18px]' },
  md: { box: 'h-11 w-11 rounded-2xl', icon: 'h-5 w-5' },
  lg: { box: 'h-14 w-14 rounded-2xl', icon: 'h-7 w-7' },
} as const

/** An icon on a soft coloured square: the way a person finds things by colour first. */
export function IconBadge({
  icon: Icon,
  tone = 'teal',
  size = 'md',
}: {
  icon: LucideIcon
  tone?: Tone
  size?: keyof typeof SIZES
}) {
  const t = TONES[tone]
  const s = SIZES[size]
  return (
    <span className={`flex shrink-0 items-center justify-center ${s.box} ${t.circle}`}>
      <Icon className={`${s.icon} ${t.icon}`} aria-hidden="true" />
    </span>
  )
}

/** The white rounded card every block sits on. */
export function SoftCard({
  children,
  className = '',
  as: Tag = 'div',
}: {
  children: ReactNode
  className?: string
  as?: 'div' | 'section'
}) {
  return (
    <Tag className={`rounded-3xl border border-gray-100 bg-white shadow-sm ${className}`}>
      {children}
    </Tag>
  )
}

/** A number with a coloured icon and a plain label. */
export function StatCard({
  icon,
  tone,
  label,
  value,
}: {
  icon: LucideIcon
  tone: Tone
  label: string
  value: ReactNode
}) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <IconBadge icon={icon} tone={tone} />
      <div className="min-w-0">
        <p className="text-xs font-medium leading-tight text-gray-500">{label}</p>
        <p className="mt-0.5 text-2xl font-bold leading-none text-gray-900 tabular-nums">{value}</p>
      </div>
    </div>
  )
}

/** A small coloured label (a status, a kind). */
export function SoftPill({
  tone,
  children,
  icon: Icon,
}: {
  tone: Tone
  children: ReactNode
  icon?: LucideIcon
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone].pill}`}
    >
      {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
      {children}
    </span>
  )
}

const AVATAR_TINTS = [
  'from-primary-100 to-sky-100 text-primary-700',
  'from-violet-100 to-sky-100 text-violet-700',
  'from-amber-100 to-rose-100 text-amber-700',
  'from-emerald-100 to-primary-100 text-emerald-700',
  'from-rose-100 to-violet-100 text-rose-700',
]

/** The same name always gets the same colours, so a person is recognised at a glance. */
export function avatarTint(name: string): string {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_TINTS[hash % AVATAR_TINTS.length]
}

export function GradientAvatar({
  name,
  initials,
  size = 'md',
}: {
  name: string
  initials: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const box =
    size === 'lg' ? 'h-14 w-14 text-lg' : size === 'sm' ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-sm'
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold ${box} ${avatarTint(name)}`}
    >
      {initials}
    </span>
  )
}

/** Nothing here yet: say what it is for and offer the one thing to do. */
export function EmptyState({
  icon,
  tone = 'teal',
  title,
  hint,
  action,
}: {
  icon: LucideIcon
  tone?: Tone
  title: string
  hint?: string
  action?: ReactNode
}) {
  return (
    <SoftCard className="px-6 py-14 text-center">
      <div className="flex justify-center">
        <IconBadge icon={icon} tone={tone} size="lg" />
      </div>
      <h3 className="mt-4 text-base font-bold text-gray-900">{title}</h3>
      {hint && (
        <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-gray-500">{hint}</p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </SoftCard>
  )
}

/** The main button: big, rounded, easy to hit. */
export const primaryButtonClass =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary-600/20 transition-all hover:-translate-y-0.5 hover:bg-primary-700 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2'

/** The quiet button next to it. */
export const secondaryButtonClass =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2'
