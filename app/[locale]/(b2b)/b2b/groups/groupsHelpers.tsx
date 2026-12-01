'use client'

import dynamic from 'next/dynamic'

export const OrgTaskForm = dynamic(
  () => import('@/components/b2b/OrgTaskForm').then((m) => ({ default: m.OrgTaskForm })),
  {
    ssr: false,
    loading: () => null,
  }
)
