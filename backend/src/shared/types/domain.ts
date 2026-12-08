export interface AuthenticatedUser {
  uid: string
  email: string | undefined
  claims?: {
    superAdmin?: boolean
    [key: string]: unknown
  }
}

/**
 * Enterprise branch-level role label. Purely informational/UI unless paired with `branchId`.
 * `null`/undefined = HQ-level access (sees all branches) — the default for every existing org.
 */
export type BranchRole = 'branch_admin' | 'admissions_manager' | 'finance_manager' | 'teacher'

export interface OrgMember {
  uid: string
  role: 'org_admin' | 'specialist'
  status: 'active' | 'inactive'
  addedAt: Date
  /**
   * Enterprise branch scoping — the single branch this member is restricted to.
   * `null`/undefined means HQ-level: the member sees every branch (default, backward compatible).
   */
  branchId?: string | null
  branchRole?: BranchRole | null
}

export interface ChildSummary {
  id: string
  name: string
  age?: number
  speechStepId?: string
  speechStepNumber?: number
  lastActiveDate?: Date
  completedTasksCount: number
}

export interface ParentInfo {
  uid: string
  displayName?: string
  email?: string
  linkedAt?: Date
  phone?: string
  whatsapp?: string
  address?: string
  fullName?: string
}

export interface ChildDetail extends ChildSummary {
  organizationId: string
  parentInfo?: ParentInfo
  recentTasks: Array<{
    id: string
    title: string
    status: 'completed' | 'pending' | 'in-progress'
    completedAt?: Date
  }>
  /** why and when the child left, when it is in the archive */
  archive?: {
    reason: string
    leftOn: string | null
    note: string | null
    archivedAt: string | null
    archivedBy: string | null
  } | null
}

export interface SpecialistNote {
  id: string
  childId: string
  orgId: string
  specialistId: string
  specialistName: string
  text: string
  tags?: string[]
  visibleToParent?: boolean
  createdAt: Date
  updatedAt: Date
}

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
    nurooPlan?: 'nuroo' | 'nuroo_business' | null
    role: 'admin' | 'specialist' | 'independent_specialist'
  }>
}

export interface ParentFeedback {
  mood: 'good' | 'ok' | 'hard'
  comment?: string
  timestamp: Date
}

export interface ActivityDay {
  date: string
  tasksAttempted: number
  tasksCompleted: number
  feedback?: ParentFeedback
}

export interface TimelineResponse {
  days: ActivityDay[]
}

export interface Organization {
  id: string
  name: string
  country?: string
  createdBy: string
  createdAt: Date
  isActive: boolean
  billingPlan?: string | null
}

export interface Invite {
  code: string
  orgId: string
  role: 'org_admin' | 'specialist' | 'parent'
  createdBy: string
  createdAt: Date
  expiresAt?: Date | null
  maxUses?: number | null
  usedCount: number
  isActive: boolean
}
