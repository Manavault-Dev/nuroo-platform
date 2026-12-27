import { useEffect, useState } from 'react'
import type { User as FirebaseUser } from 'firebase/auth'
import { onAuthChange } from '@/lib/b2b/authClient'

export const API_URL = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101').replace(/\/+$/, '')}/v1`

export interface Org {
  id: string
  name: string
  logoUrl: string | null
  coverImageUrl: string | null
  photos?: string[]
  description: string | null
  city: string | null
  country: string | null
  address: string | null
  contactPhone: string | null
  whatsappNumber: string | null
  websiteUrl: string | null
  categories: string[]
  reviewCount: number
  averageRating: number
}

export interface BookingReadiness {
  isBookable: boolean
  hasSpecialist: boolean
  hasService: boolean
  hasSlot: boolean
}

export interface Specialist {
  id: string
  fullName: string
  avatarUrl: string | null
  specialization: string | null
  bio: string | null
}

export interface Branch {
  id: string
  name: string
  address: string | null
  phone: string | null
  description: string | null
  photoUrl: string | null
}

export interface Service {
  id: string
  name: string
  description?: string | null
  durationMinutes: number
  price: number
  currency: string
  isOnline?: boolean
}

export interface Slot {
  id: string
  date: string
  startTime: string
  endTime: string
  status: string
}

export type Step = 'specialist' | 'service' | 'slot' | 'confirm' | 'success'

export function useUser() {
  const [user, setUser] = useState<FirebaseUser | null>(null)
  useEffect(() => onAuthChange(setUser), [])
  return user
}

/** What the parent must pay to keep a booking; the time is held until `dueAt`. */

export interface BookingPayment {
  invoiceId: string
  paymentUrl: string
  dueAt: string
  amount: number
  currency: string
}

// Defense-in-depth: the backend now rejects non-http(s) website URLs at
// write time, but this still guards against rows written before that fix —
// never render a stored URL as a clickable href without checking its scheme.
export function isSafeHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

// Formats YYYY-MM-DD to locale-aware display string
export function formatDate(dateStr: string, locale: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

// Returns array of YYYY-MM-DD strings starting from today
export function getDateRange(startOffset: number, count = 7): string[] {
  const dates: string[] = []
  const base = new Date()
  base.setDate(base.getDate() + startOffset)
  for (let i = 0; i < count; i++) {
    const d = new Date(base)
    d.setDate(base.getDate() + i)
    dates.push(d.toISOString().split('T')[0])
  }
  return dates
}

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  // Calls that carry a user's token must never be answered from the browser's
  // URL-keyed HTTP cache (it would hand one user's response to the next).
  const isAuthenticated = new Headers(options?.headers).has('Authorization')
  const r = await fetch(
    `${API_URL}${path}`,
    isAuthenticated ? { cache: 'no-store', ...options } : options
  )
  if (!r.ok) {
    const body = await r.json().catch(() => ({}))
    const err = Object.assign(new Error(body.error || r.statusText), { status: r.status, body })
    throw err
  }
  return r.json()
}
