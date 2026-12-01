export type LeadStatus = 'new' | 'contacted' | 'trial_booked' | 'active_client' | 'lost'

export interface Lead {
  id: string
  orgId: string
  branchId: string | null
  parentName: string
  phone: string
  email?: string | null
  childName?: string | null
  childAge?: string | null
  programInterest?: string | null
  message?: string | null
  source: 'marketplace' | 'manual' | 'referral'
  status: LeadStatus
  assignedTo?: string | null
  notes?: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface LeadBranchStat {
  branchId: string | null
  branchName: string
  total: number
  byStatus: Record<string, number>
  conversionRate: number
}
