'use client'

import { useTranslations } from 'next-intl'
import { FileText, MessageCircle, CheckSquare, TrendingUp, ClipboardList, Info } from 'lucide-react'
import { type ActivityFeedItem, type ActivityComment } from '@/lib/b2b/api'

// ── Helpers ───────────────────────────────────────────────────────────────────

export function fmtTimestamp(
  iso: string,
  locale: string,
  todayLabel: string,
  yesterdayLabel: string
): string {
  const d = new Date(iso)
  const now = new Date()
  const todayStr = now.toDateString()
  const dateLocale = locale === 'ru' ? 'ru-RU' : locale === 'ky' ? 'ky-KG' : 'en-US'
  const time = d.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === todayStr) return `${todayLabel} ${time}`
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return `${yesterdayLabel} ${time}`
  return d.toLocaleDateString(dateLocale, { day: 'numeric', month: 'long' })
}

export function typeIcon(type: ActivityFeedItem['type']): { icon: React.ReactNode; color: string } {
  switch (type) {
    case 'specialist_note':
      return { icon: <FileText className="w-4 h-4" />, color: 'text-teal-600' }
    case 'parent_comment':
      return { icon: <MessageCircle className="w-4 h-4" />, color: 'text-blue-600' }
    case 'assignment_created':
    case 'assignment_completed':
    case 'assignment_reviewed':
      return { icon: <CheckSquare className="w-4 h-4" />, color: 'text-green-600' }
    case 'progress_update':
      return { icon: <TrendingUp className="w-4 h-4" />, color: 'text-purple-600' }
    case 'intake_form_completed':
      return { icon: <ClipboardList className="w-4 h-4" />, color: 'text-orange-600' }
    case 'system_event':
    default:
      return { icon: <Info className="w-4 h-4" />, color: 'text-gray-400' }
  }
}

export function roleBadge(
  role: ActivityFeedItem['authorRole'] | ActivityComment['authorRole']
): string {
  switch (role) {
    case 'specialist':
      return 'bg-teal-50 text-teal-700'
    case 'parent':
      return 'bg-blue-50 text-blue-700'
    case 'admin':
    case 'org_admin':
      return 'bg-purple-50 text-purple-700'
    case 'system':
    default:
      return 'bg-gray-50 text-gray-500'
  }
}

export function roleLabel(
  role: ActivityFeedItem['authorRole'] | ActivityComment['authorRole'],
  t: ReturnType<typeof useTranslations>
): string {
  switch (role) {
    case 'specialist':
      return t('roleSpecialist')
    case 'parent':
      return t('roleParent')
    case 'admin':
      return t('roleAdmin')
    case 'org_admin':
      return t('roleOrgAdmin')
    case 'system':
      return t('roleSystem')
  }
}
