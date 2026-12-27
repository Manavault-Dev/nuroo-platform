import type { ApiCoreCtor } from '../core'
import { cache } from '../core'
import type { OrgBranding } from '../../types'
import type { JoinRequestItem, ParentJoinLinkView } from '../types/children'
import type { Branch, BranchRole } from '../types/organization'

export function withOrganizationApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class OrganizationApi extends Base {
    // Team
    async getTeam(orgId: string) {
      return this.cachedRequest<
        Array<{
          uid: string
          email: string
          name: string
          role: 'admin' | 'specialist'
          joinedAt: string
          branchId: string | null
          branchRole: BranchRole | null
          isOwner?: boolean
        }>
      >(`/orgs/${orgId}/team`, `team:${orgId}`, 'default')
    }

    async removeMember(orgId: string, uid: string) {
      cache.invalidate(`team:${orgId}`)
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/members/${uid}`, { method: 'DELETE' })
    }

    async updateMemberRole(orgId: string, uid: string, role: 'org_admin' | 'specialist') {
      cache.invalidate(`team:${orgId}`)
      return this.request<{ ok: boolean; role: string; branchRole?: BranchRole | null }>(
        `/orgs/${orgId}/members/${uid}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ role }),
        }
      )
    }

    async assignMemberBranch(
      orgId: string,
      uid: string,
      data: { branchId: string | null; branchRole?: BranchRole | null }
    ) {
      cache.invalidate(`team:${orgId}`)
      return this.request<{
        ok: boolean
        branchId: string | null
        branchRole: BranchRole | null
        role?: 'org_admin' | 'specialist'
      }>(`/orgs/${orgId}/members/${uid}/branch`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      })
    }

    // Invites
    async createInvite(
      orgId: string,
      options?: { role?: string; maxUses?: number; expiresInDays?: number }
    ) {
      cache.invalidate('invites')
      return this.request<{ ok: boolean; inviteCode: string; expiresAt: string }>(
        `/orgs/${orgId}/invites`,
        {
          method: 'POST',
          body: JSON.stringify({
            role: options?.role || 'specialist',
            maxUses: options?.maxUses,
            expiresInDays: options?.expiresInDays || 30,
          }),
        }
      )
    }

    // Ownership transfer (owner only): one-time code the new owner redeems via acceptInvite
    async getOrgTransfer(orgId: string) {
      return this.request<{ ok: boolean; transfer: { code: string; expiresAt: string } | null }>(
        `/orgs/${orgId}/transfer`
      )
    }

    async createOrgTransfer(orgId: string) {
      return this.request<{ ok: boolean; transfer: { code: string; expiresAt: string } }>(
        `/orgs/${orgId}/transfer`,
        { method: 'POST' }
      )
    }

    async cancelOrgTransfer(orgId: string) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/transfer`, { method: 'DELETE' })
    }

    // Self-serve: create org and become org admin
    async createMyOrganization(
      name: string,
      country?: string,
      plan?: 'nuroo' | 'nuroo_business',
      specializations?: string[],
      type?: 'kindergarten' | 'development_center' | 'school' | 'specialist' | 'other'
    ) {
      cache.invalidate('profile')
      cache.invalidate('organizations')
      return this.request<{ ok: boolean; orgId: string; name: string; country: string | null }>(
        '/orgs',
        {
          method: 'POST',
          body: JSON.stringify({
            name,
            country,
            plan,
            specializations,
            type,
            // for countries with several zones the device knows which one is meant
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        }
      )
    }

    async updateOrganization(
      orgId: string,
      updates: {
        name?: string
        country?: string
        city?: string
        categories?: string[]
        description?: string
        address?: string
        contactPhone?: string
        whatsappNumber?: string
        websiteUrl?: string
        logoUrl?: string
        coverImageUrl?: string
        logoPositionX?: number | null
        logoPositionY?: number | null
        logoScale?: number | null
        coverPositionX?: number | null
        coverPositionY?: number | null
        coverScale?: number | null
        isPublicMarketplaceEnabled?: boolean
      }
    ) {
      cache.invalidate('profile')
      cache.invalidate('organizations')
      return this.request<{
        ok: boolean
        org: {
          id: string
          name: string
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
          createdBy: string
          createdAt: string
          isActive: boolean
          billingPlan?: string | null
        }
      }>(`/orgs/${orgId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
    }

    async deleteOrganization(orgId: string) {
      cache.invalidate('profile')
      cache.invalidate('organizations')
      return this.request<{ ok: boolean }>(`/orgs/${orgId}`, {
        method: 'DELETE',
      })
    }

    async getOrgDetails(orgId: string): Promise<{ photos?: string[]; [key: string]: unknown }> {
      const res = await this.request<{ ok: boolean; org: Record<string, unknown> }>(
        `/orgs/${orgId}`
      )
      return res.org as { photos?: string[]; [key: string]: unknown }
    }

    async uploadOrganizationImage(orgId: string, file: File, kind: 'logo' | 'cover' | 'photo') {
      const formData = new FormData()
      formData.append('kind', kind)
      formData.append('media', file)

      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/media`, {
        method: 'POST',
        body: formData,
        headers,
      })

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new Error(error.error || error.message || 'Upload failed')
      }

      return response.json() as Promise<{
        ok: boolean
        kind: 'logo' | 'cover' | 'photo'
        url: string
      }>
    }

    async removeOrgPhoto(orgId: string, url: string) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/media/photo`, {
        method: 'DELETE',
        body: JSON.stringify({ url }),
      })
    }

    async getOrgBranding(orgId: string) {
      return this.cachedRequest<{ ok: boolean; branding: OrgBranding | null }>(
        `/orgs/${orgId}/branding`,
        `branding:${orgId}`,
        'default'
      )
    }

    async updateOrgBranding(orgId: string, updates: OrgBranding) {
      cache.invalidate(`branding:${orgId}`)
      return this.request<{ ok: boolean; branding: OrgBranding | null }>(
        `/orgs/${orgId}/branding`,
        {
          method: 'PUT',
          body: JSON.stringify(updates),
        }
      )
    }

    // Organization-wide parent join link (one link for the parents' WhatsApp group)
    async getParentJoinLink(orgId: string) {
      return this.request<ParentJoinLinkView>(`/orgs/${orgId}/parent-join-link`)
    }

    async createParentJoinLink(orgId: string) {
      return this.request<ParentJoinLinkView>(`/orgs/${orgId}/parent-join-link`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
    }

    async rotateParentJoinLink(orgId: string) {
      return this.request<ParentJoinLinkView>(`/orgs/${orgId}/parent-join-link/rotate`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
    }

    async updateParentJoinLink(
      orgId: string,
      changes: { enabled?: boolean; requireApproval?: boolean }
    ) {
      return this.request<ParentJoinLinkView>(`/orgs/${orgId}/parent-join-link`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      })
    }

    async getJoinRequests(orgId: string) {
      return this.request<{ requests: JoinRequestItem[] }>(`/orgs/${orgId}/join-requests`)
    }

    /** `childId` links the parent to an existing child; null creates a new child record. */
    async approveJoinRequest(orgId: string, requestId: string, childId: string | null) {
      cache.invalidate(`children:${orgId}`)
      return this.request<{ ok: boolean; childId: string }>(
        `/orgs/${orgId}/join-requests/${requestId}/approve`,
        { method: 'POST', body: JSON.stringify({ childId }) }
      )
    }

    async rejectJoinRequest(orgId: string, requestId: string) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/join-requests/${requestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
    }

    // Branches
    async getBranches(orgId: string) {
      return this.cachedRequest<{ ok: boolean; branches: Branch[] }>(
        `/orgs/${orgId}/branches`,
        `branches:${orgId}`,
        'branches'
      )
    }

    async getBranchStats(orgId: string) {
      return this.request<{
        ok: boolean
        month: string
        stats: Array<{
          branchId: string
          name: string
          revenueThisMonth: number
          expensesThisMonth: number
          operatingProfitThisMonth: number
          unpaidCount: number
          unpaidAmount: number
          teamCount: number
        }>
        totals: {
          revenueThisMonth: number
          expensesThisMonth: number
          operatingProfitThisMonth: number
          unpaidCount: number
          unpaidAmount: number
          teamCount: number
        }
        /** money that belongs to no branch; null for an admin of a single branch */
        unassigned: {
          revenueThisMonth: number
          expensesThisMonth: number
          operatingProfitThisMonth: number
          unpaidCount: number
          unpaidAmount: number
        } | null
      }>(`/orgs/${orgId}/branches/stats`)
    }

    async createBranch(
      orgId: string,
      data: {
        name: string
        address?: string
        phone?: string
        contactPerson?: string
        description?: string
        photoUrl?: string
      }
    ) {
      cache.invalidate(`branches:${orgId}`)
      return this.request<{ ok: boolean; branch: Branch }>(`/orgs/${orgId}/branches`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    }

    async updateBranch(
      orgId: string,
      branchId: string,
      data: Partial<{
        name: string
        address: string
        phone: string
        contactPerson: string
        description: string
        photoUrl: string
      }>
    ) {
      cache.invalidate(`branches:${orgId}`)
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/branches/${branchId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      })
    }

    async deleteBranch(orgId: string, branchId: string) {
      cache.invalidate(`branches:${orgId}`)
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/branches/${branchId}`, {
        method: 'DELETE',
      })
    }

    // ── Organization reviews ────────────────────────────────────────────────────

    async getOrgReviewsAdmin(orgId: string) {
      return this.request<{
        ok: boolean
        reviews: {
          id: string
          authorId: string
          authorName: string
          rating: number
          text: string
          status: 'published' | 'removed'
          createdAt: string
          updatedAt: string
          isVerifiedEnrollment: boolean
        }[]
        reviewCount: number
        averageRating: number
      }>(`/orgs/${orgId}/reviews`)
    }

    async updateReviewStatus(orgId: string, reviewId: string, status: 'published' | 'removed') {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/reviews/${reviewId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      })
    }
  }
}
