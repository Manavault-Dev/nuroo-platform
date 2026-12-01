'use client'

import { Suspense } from 'react'
import { PlanGate } from '@/components/b2b/PlanGate'
import { ReportsContent } from '@/components/b2b/reports/ReportsContent'
import { ReportsSpinner } from '@/components/b2b/reports/content/reportsContentHelpers'

export default function ReportsPage() {
  return (
    <PlanGate feature="reports">
      <Suspense fallback={<ReportsSpinner />}>
        <ReportsContent />
      </Suspense>
    </PlanGate>
  )
}
