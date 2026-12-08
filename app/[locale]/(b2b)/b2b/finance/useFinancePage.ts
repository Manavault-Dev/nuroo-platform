'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient, type Branch } from '@/lib/b2b/api'
import { Tab, resolveActiveTab } from './financeHelpers'

/** The state of the finance page: which tab is open and the branches to filter by. */
export function useFinancePage() {
  const t = useTranslations('b2b.pages.finance')
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { orgId, isAdmin, isLoading } = usePageAuth()
  const activeTab = resolveActiveTab(searchParams.get('tab'))
  const visibleTabs: Tab[] = ['invoices', 'expenses', 'summary']

  const [branches, setBranches] = useState<Branch[]>([])
  const [branchFilter, setBranchFilter] = useState('')

  useEffect(() => {
    if (!orgId || !isAdmin) return
    apiClient
      .getBranches(orgId)
      .then((res) => setBranches(res.branches ?? []))
      .catch(() => setBranches([]))
  }, [orgId, isAdmin])

  // Money is for admins; attendance moved to its own page, which is where old links go.
  useEffect(() => {
    if (isLoading) return
    if (!isAdmin) router.replace('/b2b/attendance')
  }, [isLoading, isAdmin, router])

  const handleTabChange = (tab: Tab) => {
    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.set('tab', tab)
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false })
  }

  return {
    t,
    orgId,
    isAdmin,
    isLoading,
    activeTab,
    visibleTabs,
    branches,
    branchFilter,
    setBranchFilter,
    handleTabChange,
  }
}
