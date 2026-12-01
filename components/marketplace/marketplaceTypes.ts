export interface PublicOrg {
  id: string
  name: string
  logoUrl: string | null
  coverImageUrl: string | null
  description: string | null
  city: string | null
  country: string | null
  address: string | null
  categories: string[]
  contactPhone: string | null
  reviewCount: number
  averageRating: number
  isOnline?: boolean
  plan?: 'nuroo' | 'nuroo_business'
  specialization?: string
  priceFrom?: number | null
  currency?: string
  ageMin?: number | null
  ageMax?: number | null
  languages?: string[]
}

export interface PublicCohort {
  id: string
  orgId: string
  orgName: string
  title: string
  format: 'online' | 'offline' | 'hybrid'
  startDate: string
  schedule?: string // e.g. "Пн / Ср / Пт · 16:00"
  spotsLeft: number
  price: number
  currency: string
  category?: string
  ageMin?: number
  ageMax?: number
  coverUrl?: string
  city?: string
}

export type ActiveTab = 'specialists' | 'centers' | 'programs' | 'events'

export interface PublicEvent {
  id: string
  orgId: string
  orgName: string
  orgLogoUrl: string | null
  title: string
  description: string
  coverUrl: string | null
  date: string
  endDate: string | null
  location: string
  city: string | null
  format: 'online' | 'offline' | 'hybrid'
  price: number
  currency: string
  spotsTotal: number
  spotsLeft: number
  registeredCount: number
  category: string | null
  ageMin: number | null
  ageMax: number | null
}

export const API_URL = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101').replace(/\/+$/, '')}/v1`

// ─── Program card ─────────────────────────────────────────────────────────────

export const FORMAT_COLORS: Record<string, string> = {
  online: 'bg-blue-50  text-blue-700  dark:bg-blue-900/30  dark:text-blue-300',
  offline: 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  hybrid: 'bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
}
