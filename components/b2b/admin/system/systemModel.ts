import { db as _db } from '@/lib/firebase/config'
import { type Firestore } from 'firebase/firestore'

export const db = _db as Firestore

export interface MaintenanceConfig {
  enabled: boolean
  title: string
  message: string
  estimatedEnd: string | null
  platforms: string[] | 'all'
  bypassUids: string[]
}

export interface ForceUpdatePlatform {
  minVersion: string
  storeUrl: string
}

export interface FeatureFlags {
  booking: boolean
  aiTasks: boolean
  cohorts: boolean
  courses: boolean
  calendarSync: boolean
  billing: boolean
  askNuroo: boolean
  progressTracking: boolean
}

/** Free access for everyone without a paid subscription (read by the backend). */

export interface EarlyAccessConfig {
  enabled: boolean
  /** ISO date-time the free period ends; null = no end date */
  endsAt: string | null
}

export interface AppRemoteConfig {
  maintenance: MaintenanceConfig
  earlyAccess: EarlyAccessConfig
  forceUpdate: { ios: ForceUpdatePlatform; android: ForceUpdatePlatform }
  features: FeatureFlags
  _updatedAt: unknown
  _updatedBy: string | null
}

export const DEFAULT_CONFIG: AppRemoteConfig = {
  maintenance: {
    enabled: false,
    title: 'Технические работы',
    message: 'Мы проводим плановое обслуживание. Скоро вернёмся.',
    estimatedEnd: null,
    platforms: 'all',
    bypassUids: [],
  },
  earlyAccess: { enabled: false, endsAt: null },
  forceUpdate: {
    ios: { minVersion: '0.0.0', storeUrl: 'https://apps.apple.com/' },
    android: { minVersion: '0.0.0', storeUrl: 'https://play.google.com/' },
  },
  features: {
    booking: true,
    aiTasks: true,
    cohorts: true,
    courses: true,
    calendarSync: true,
    billing: true,
    askNuroo: true,
    progressTracking: true,
  },
  _updatedAt: null,
  _updatedBy: null,
}

export const FEATURE_LABELS: Record<keyof FeatureFlags, string> = {
  booking: 'Запись / Booking',
  aiTasks: 'AI-задания',
  cohorts: 'Группы / Наборы',
  courses: 'Маркетплейс курсов',
  calendarSync: 'Google Calendar',
  billing: 'Биллинг',
  askNuroo: 'Чат «Спроси Нуру»',
  progressTracking: 'Отслеживание прогресса',
}

/** ISO date-time -> value for <input type="date"> in the admin's own time zone. */

export function toDateInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** <input type="date"> value -> end of that day (local time) as ISO; '' -> no end. */

export function fromDateInputValue(value: string): string | null {
  if (!value) return null
  const d = new Date(`${value}T23:59:59`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}
