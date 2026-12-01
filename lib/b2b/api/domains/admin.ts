import type { ApiCoreCtor } from '../core'
import { cache } from '../core'

export function withAdminApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class AdminApi extends Base {
    // Admin: Organizations
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async listOrganizations() {
      return this.cachedRequest<{ ok: boolean; organizations: any[]; count: number }>(
        '/admin/organizations',
        'admin:organizations',
        'organizations'
      )
    }

    async createOrganization(name: string, country?: string) {
      cache.invalidate('admin:organizations')
      return this.request<{ ok: boolean; orgId: string; name: string }>('/admin/organizations', {
        method: 'POST',
        body: JSON.stringify({ name, country }),
      })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getOrgSpecialists(orgId: string) {
      return this.cachedRequest<{ ok: boolean; specialists: any[]; count: number }>(
        `/admin/orgs/${orgId}/specialists`,
        `admin:specialists:${orgId}`,
        'default'
      )
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getOrgParents(orgId: string) {
      return this.cachedRequest<{ ok: boolean; parents: any[]; count: number }>(
        `/admin/orgs/${orgId}/parents`,
        `admin:parents:${orgId}`,
        'default'
      )
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getOrgChildren(orgId: string) {
      return this.cachedRequest<{ ok: boolean; children: any[]; count: number }>(
        `/admin/orgs/${orgId}/children`,
        `admin:children:${orgId}`,
        'default'
      )
    }

    // Admin: Invites
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async listInvites() {
      return this.cachedRequest<{ ok: boolean; invites: any[]; count: number }>(
        '/admin/invites',
        'admin:invites',
        'default'
      )
    }

    async generateInviteCode(data: {
      orgId: string
      role: string
      expiresAt?: string
      maxUses?: number
    }) {
      cache.invalidate('admin:invites')
      return this.request<{ ok: boolean; code: string; inviteLink: string }>('/admin/invites', {
        method: 'POST',
        body: JSON.stringify(data),
      })
    }
  }
}
