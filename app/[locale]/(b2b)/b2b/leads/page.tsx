'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useRouter } from '@/i18n/navigation'
import { PageSpinner } from '@/components/ui/Spinner'

/** Requests live on the bookings page now; old links and bookmarks land there. */
export default function LeadsRedirectPage() {
  const router = useRouter()
  const orgId = useSearchParams().get('orgId')

  useEffect(() => {
    const params = new URLSearchParams({ tab: 'leads' })
    if (orgId) params.set('orgId', orgId)
    router.replace(`/b2b/bookings?${params.toString()}`)
  }, [router, orgId])

  return <PageSpinner />
}
