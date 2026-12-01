import { type LeadStatus } from '@/lib/b2b/api'

export type LeadsT = (key: string, values?: Record<string, string | number>) => string

export const STATUS_COLUMN_IDS: { id: LeadStatus; accent: string }[] = [
  { id: 'new', accent: 'bg-blue-500' },
  { id: 'contacted', accent: 'bg-amber-500' },
  { id: 'trial_booked', accent: 'bg-purple-500' },
  { id: 'active_client', accent: 'bg-green-500' },
  { id: 'lost', accent: 'bg-gray-400' },
]

export const KNOWN_SOURCES = ['marketplace', 'manual', 'referral']

export function formatShortDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
}
