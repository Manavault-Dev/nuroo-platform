export interface SpecialistProfile {
  uid: string
  email: string
  name: string
  organizations: Array<{
    orgId: string
    orgName: string
    country?: string | null
    city?: string | null
    categories?: string[] | null
    description?: string | null
    address?: string | null
    contactPhone?: string | null
    whatsappNumber?: string | null
    websiteUrl?: string | null
    logoUrl?: string | null
    coverImageUrl?: string | null
    logoPositionX?: number | null
    logoPositionY?: number | null
    logoScale?: number | null
    coverPositionX?: number | null
    coverPositionY?: number | null
    coverScale?: number | null
    isPublicMarketplaceEnabled?: boolean
    role: 'admin' | 'specialist' | 'independent_specialist'
    /** Product tier: 'nuroo' ($15) | 'nuroo_business' ($50). Null = legacy (treat as business) */
    nurooPlan?: 'nuroo' | 'nuroo_business' | null
  }>
}

export interface Branch {
  id: string
  name: string
  address?: string | null
  phone?: string | null
  contactPerson?: string | null
  description?: string | null
  photoUrl?: string | null
  createdAt?: string | null
}

/** Enterprise branch-level role label — informational, paired with a member's branchId. */
export type BranchRole = 'branch_admin' | 'admissions_manager' | 'finance_manager' | 'teacher'

export const BRANCH_ROLE_LABELS: Record<BranchRole, string> = {
  branch_admin: 'Администратор филиала',
  admissions_manager: 'Менеджер по заявкам',
  finance_manager: 'Финансовый менеджер',
  teacher: 'Преподаватель',
}
