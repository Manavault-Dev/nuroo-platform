export type LandingOrg = {
  id: string
  name: string
  logoUrl: string | null
  coverImageUrl: string | null
  city: string | null
  country?: string | null
  address?: string | null
  categories: string[]
  contactPhone?: string | null
  averageRating: number
  reviewCount: number
  plan?: 'nuroo' | 'nuroo_business'
}

export type LandingCohort = {
  id: string
  title: string
  orgName: string
  coverUrl?: string
  schedule?: string
  spotsLeft: number
  price: number
  currency: string
  ageMin?: number
  ageMax?: number
}

export type LandingEvent = {
  id: string
  title: string
  orgName: string
  coverUrl: string | null
  date: string
  location: string
  city: string | null
  price: number
  currency: string
  spotsLeft: number
}

export type LandingMarketplaceData = {
  orgs: LandingOrg[]
  cohorts: LandingCohort[]
  events: LandingEvent[]
}
