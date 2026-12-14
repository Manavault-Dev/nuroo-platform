'use client'

export interface ChildInvite {
  childId: string
  childName: string
  groupLabel: string | null
  token: string
  link: string
  status: 'pending' | 'claimed' | 'pending_review'
}

export interface InviteCode {
  inviteCode: string
  expiresAt: string
  role?: 'specialist' | 'org_admin' | 'admin'
  maxUses?: number | null
  orgId?: string
  type?: 'specialist' | 'parent'
}

export function valueOrDefault(value: number | null | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export type TabKey = 'group' | 'child' | 'parent' | 'specialist'
