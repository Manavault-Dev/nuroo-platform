'use client'

import { PlanGate } from '@/components/b2b/PlanGate'
import { LeadsBoard } from '@/components/b2b/leads/LeadsBoard'

export default function LeadsPage() {
  return (
    <PlanGate feature="advanced_crm">
      <LeadsBoard />
    </PlanGate>
  )
}
