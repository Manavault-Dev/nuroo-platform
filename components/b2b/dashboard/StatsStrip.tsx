'use client'

import { useTranslations } from 'next-intl'
import { Baby, Flame, HeartHandshake, Stethoscope, type LucideIcon } from 'lucide-react'
import type { StatId, StatTile } from '@/lib/b2b/dashboardRules'

const LOOK: Record<
  StatId,
  { label: string; hint: string; icon: LucideIcon; circle: string; tint: string }
> = {
  specialists: {
    label: 'statSpecialists',
    hint: 'statHintSpecialists',
    icon: Stethoscope,
    circle: 'bg-violet-100',
    tint: 'text-violet-600',
  },
  children: {
    label: 'statChildren',
    hint: 'statHintChildren',
    icon: Baby,
    circle: 'bg-sky-100',
    tint: 'text-sky-600',
  },
  connected: {
    label: 'statConnected',
    hint: 'statHintConnected',
    icon: HeartHandshake,
    circle: 'bg-primary-100',
    tint: 'text-primary-600',
  },
  active: {
    label: 'statActive',
    hint: 'statHintActive',
    icon: Flame,
    circle: 'bg-amber-100',
    tint: 'text-amber-600',
  },
}

/** Four friendly numbers. Where there is nothing yet it says when it will show, not "0". */
export function StatsStrip({ tiles }: { tiles: StatTile[] }) {
  const t = useTranslations('b2b.pages.dashboard')
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => {
        const look = LOOK[tile.id]
        const Icon = look.icon
        return (
          <div
            key={tile.id}
            className="flex items-center gap-3.5 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm"
          >
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${look.circle}`}
            >
              <Icon className={`h-6 w-6 ${look.tint}`} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <dt className="text-xs font-medium leading-tight text-gray-500">{t(look.label)}</dt>
              <dd className="mt-0.5">
                {tile.value === null ? (
                  <span className="block text-xs leading-snug text-gray-400">{t(look.hint)}</span>
                ) : (
                  <span className="text-2xl font-bold leading-none text-gray-900 tabular-nums">
                    {tile.value}
                  </span>
                )}
              </dd>
            </div>
          </div>
        )
      })}
    </dl>
  )
}
