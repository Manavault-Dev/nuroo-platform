'use client'

import { useTranslations } from 'next-intl'
import { formatValue } from '@/components/b2b/child/childFormat'

export function InfoRow({
  label,
  value,
  t,
  compact = false,
}: {
  label: string
  value?: string | number | boolean | string[] | null
  t: ReturnType<typeof useTranslations>
  compact?: boolean
}) {
  const display = formatValue(value, t)
  if (!display) return null
  return (
    <div
      className={`grid gap-1 border-b border-gray-100 last:border-0 sm:grid-cols-[minmax(140px,220px),1fr] sm:gap-5 ${
        compact ? 'py-2' : 'py-3'
      }`}
    >
      <span className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</span>
      <span className="text-sm font-medium leading-6 text-gray-800 break-words">{display}</span>
    </div>
  )
}

export function OverviewCard({
  icon,
  title,
  children,
  accent = 'teal',
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
  accent?: string
}) {
  const iconTone: Record<string, string> = {
    teal: 'bg-teal-50 text-teal-700 ring-teal-100',
    blue: 'bg-blue-50 text-blue-700 ring-blue-100',
    violet: 'bg-violet-50 text-violet-700 ring-violet-100',
    amber: 'bg-amber-50 text-amber-700 ring-amber-100',
    rose: 'bg-rose-50 text-rose-700 ring-rose-100',
  }
  return (
    <section className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ring-1 ${
            iconTone[accent] ?? iconTone.teal
          }`}
        >
          {icon}
        </span>
        <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
      </div>
      <div className="px-5 py-2">{children}</div>
    </section>
  )
}
