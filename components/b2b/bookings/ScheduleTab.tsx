'use client'

import { Loader2 } from 'lucide-react'
import { SpecialistPicker } from './schedule/SpecialistPicker'
import { ScheduleCard } from './schedule/ScheduleCard'
import { BlockingCalendarCard } from './schedule/BlockingCalendarCard'
import { useScheduleTab } from './schedule/useScheduleTab'

export function ScheduleTab(props: { orgId: string; isAdmin: boolean; specialistId?: string }) {
  const ctx = useScheduleTab(props)
  const { selectedUid, loading } = ctx

  // ── Render ────────────────────────────────────────────────────────────────────

  if (loading)
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
      </div>
    )

  return (
    <div className="space-y-4">
      <SpecialistPicker ctx={ctx} />

      {selectedUid && (
        <>
          <ScheduleCard ctx={ctx} />

          <BlockingCalendarCard ctx={ctx} />
        </>
      )}
    </div>
  )
}
