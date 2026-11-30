/** Mirrors the response of GET /admin/pulse (backend orgPulse.service.ts). */
export type OrgHealth = 'healthy' | 'warning' | 'risk' | 'new'

interface PulseOrgRow {
  orgId: string
  name: string
  createdAt: string | null
  children: number
  connectedParents: number
  invitesSent: number
  invitesClaimed: number
  waitingRequests: number
  postsInWindow: number
  lastPostAt: string | null
  health: OrgHealth
  reason: string
}

interface PeriodCounts {
  newOrganizations: number
  newChildren: number
  invitesCreated: number
  invitesClaimed: number
  postsPublished: number
  parentsJoinedByLink: number
}

export interface PulseReport {
  generatedAt: string
  windowDays: 7 | 30
  totals: {
    organizations: number
    activeOrganizations: number
    children: number
    connectedParents: number
    invitesSent: number
    invitesClaimed: number
    waitingRequests: number
  }
  period: PeriodCounts
  previous: PeriodCounts
  funnel: { created: number; opened: number; claimed: number; pendingReview: number }
  orgs: PulseOrgRow[]
}
