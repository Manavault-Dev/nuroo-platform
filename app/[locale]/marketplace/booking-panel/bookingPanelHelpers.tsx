'use client'

export const API = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101').replace(/\/+$/, '')}/v1`

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PanelOrg {
  id: string
  name: string
  logoUrl: string | null
  coverImageUrl: string | null
  description: string | null
  city: string | null
  isOnline?: boolean
  categories: string[]
  averageRating: number
  reviewCount: number
}

export interface Specialist {
  id: string
  name: string
  role?: string
  avatarUrl?: string | null
}

export interface Service {
  id: string
  name: string
  duration?: number
  price?: number
  currency?: string
  isOnline?: boolean
}

export interface Slot {
  id: string
  date: string
  startTime: string
  endTime: string
}

export type Step = 'pick' | 'confirm' | 'done'

export const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

export const MO = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]

export function DetailRow({
  label,
  value,
  bold,
}: {
  label: string
  value: string
  bold?: boolean
}) {
  return (
    <div className="flex justify-between items-start gap-4">
      <span className="text-sm text-gray-500 dark:text-gray-400 flex-shrink-0">{label}</span>
      <span
        className={`text-sm text-right ${bold ? 'font-semibold text-gray-900 dark:text-white' : 'text-gray-700 dark:text-gray-200'}`}
      >
        {value}
      </span>
    </div>
  )
}
