'use client'

import { Users, User, Building2 } from 'lucide-react'
import {
  type AudienceChild,
  type AudienceGroup,
  type CreateOrgPostInput,
  type OrgPost,
  type OrgPostAudienceType,
} from '@/lib/b2b/orgPosts'

export interface Props {
  mode: 'create' | 'edit'
  isAdmin: boolean
  groups: AudienceGroup[]
  childList: AudienceChild[]
  orgId: string
  /** admins: open the photo consent list */
  onOpenConsents?: () => void
  /** bumped when consents changed, so the photo check runs again */
  consentVersion?: number
  /** edit mode: the post being changed */
  post?: OrgPost
  /** label of the audience, shown read-only while editing */
  audienceLabel?: string
  onClose: () => void
  onCreate: (input: CreateOrgPostInput) => Promise<void>
  onUpdate: (patch: { title: string | null; body: string }) => Promise<void>
}

export const AUDIENCE_ICON: Record<OrgPostAudienceType, typeof Users> = {
  organization: Building2,
  group: Users,
  child: User,
}
