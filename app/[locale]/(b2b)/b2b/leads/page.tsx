'use client'

import { useEffect } from 'react'
import { useRouter } from '@/i18n/navigation'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { PageSpinner } from '@/components/ui/Spinner'
import { PlanGate } from '@/components/b2b/PlanGate'
import { LeadsBoard } from '@/components/b2b/leads/LeadsBoard'

export default function LeadsPage() {
  const router = useRouter()
  const { profile, isAdmin, isLoading } = usePageAuth()

  // Leads are future clients' names and phones — admins only (the server refuses others too).
  useEffect(() => {
    if (isLoading) return
    if (!profile) router.replace('/b2b/login')
    else if (!isAdmin) router.replace('/b2b')
  }, [isLoading, profile, isAdmin, router])

  if (isLoading || !isAdmin) return <PageSpinner />

  return (
    <PlanGate feature="advanced_crm">
      <LeadsBoard />
    </PlanGate>
  )
}
