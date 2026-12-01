'use client'

import { useTranslations } from 'next-intl'
import { Activity, Plus } from 'lucide-react'

// ── Sub-components ─────────────────────────────────────────────────────────────

export function SkeletonCard() {
  return (
    <div className="bg-white border border-gray-100 rounded-xl p-4 space-y-3 animate-pulse shadow-sm">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 bg-gray-200 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <div className="h-3.5 bg-gray-200 rounded w-40" />
          <div className="h-3 bg-gray-100 rounded w-24" />
        </div>
      </div>
      <div className="h-4 bg-gray-100 rounded w-full" />
      <div className="h-4 bg-gray-100 rounded w-3/4" />
    </div>
  )
}

export function EmptyState({ onAddNote }: { onAddNote: () => void }) {
  const t = useTranslations('b2b.activityFeed')
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
        <Activity className="w-7 h-7 text-gray-400" />
      </div>
      <p className="text-base font-semibold text-gray-700 mb-1">{t('emptyTitle')}</p>
      <p className="text-sm text-gray-500 max-w-xs mb-5">{t('emptyDescription')}</p>
      <button
        onClick={onAddNote}
        className="flex items-center gap-1.5 px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
      >
        <Plus className="w-4 h-4" /> {t('addFirstNote')}
      </button>
    </div>
  )
}
