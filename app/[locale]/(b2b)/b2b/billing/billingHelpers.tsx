'use client'

import type { BillingMode } from '@/lib/b2b/api'

export interface BillingStatus {
  active: boolean
  planId: string | null
  source: 'subscription' | 'free_trial' | 'early_access' | null
  billingStatus:
    | 'trialing'
    | 'early_access'
    | 'active'
    | 'manual_active'
    | 'past_due'
    | 'expired'
    | 'cancelled'
    | 'canceled'
    | null
  badge: string | null
  expiresAt: string | null
  usage: {
    children: number
    specialists: number
    childrenLimit: number | null
    specialistsLimit: number | null
  } | null
  features: Record<string, boolean> | null
  error?: string
  trial: {
    active: boolean
    planId: string | null
    startedAt: string | null
    expiresAt: string | null
  } | null
  // Stripe fields
  stripeStatus?: 'trialing' | 'active' | 'past_due' | 'canceled' | null
  stripeCustomerId?: string
  trialEndsAt?: string | null
  currentPeriodEnd?: string | null
  // Billing mode from backend
  billingMode?: BillingMode
  // Direct billing doc fields (manual/nuroo provider)
  billing?: {
    status?: string | null
    plan?: string | null
    provider?: string | null
    trialEndsAt?: string | null
    currentPeriodEnd?: string | null
    cancelAtPeriodEnd?: boolean
  }
}

export type DateLike =
  | string
  | number
  | Date
  | { seconds?: number; _seconds?: number; toDate?: () => Date }
  | null
  | undefined

export function parseDateLike(value: DateLike): Date | null {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'number') {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  if (typeof value === 'string') {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  if (typeof value.toDate === 'function') {
    const date = value.toDate()
    return Number.isNaN(date.getTime()) ? null : date
  }
  const seconds = value.seconds ?? value._seconds
  if (typeof seconds === 'number') {
    const date = new Date(seconds * 1000)
    return Number.isNaN(date.getTime()) ? null : date
  }
  return null
}
