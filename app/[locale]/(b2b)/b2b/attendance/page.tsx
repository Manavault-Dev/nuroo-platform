'use client'

import { PageSpinner } from '@/components/ui/Spinner'
import { PlanGate } from '@/components/b2b/PlanGate'
import { AttendanceBoard } from '@/components/b2b/attendance/AttendanceBoard'
import { usePageAuth } from '@/lib/b2b/usePageAuth'

export default function AttendancePage() {
  const { orgId, isLoading } = usePageAuth()
  if (isLoading) return <PageSpinner />

  return (
    <PlanGate feature="attendance">
      <div className="p-4 sm:p-6 lg:p-8">{orgId && <AttendanceBoard orgId={orgId} />}</div>
    </PlanGate>
  )
}
