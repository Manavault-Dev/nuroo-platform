import type { ApiCoreCtor } from '../core'
import { cache } from '../core'
import type { SpecialistProfile } from '../types/organization'

export function withAccountApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class AccountApi extends Base {
    // Auth & Profile
    async getMe() {
      return this.cachedRequest<SpecialistProfile>('/me', 'profile:me', 'profile')
    }

    async createProfile(name?: string) {
      cache.invalidate('profile')
      return this.request<{ ok: boolean; specialist: SpecialistProfile }>('/me', {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
    }

    async getSession() {
      return this.request<{ ok: boolean; hasOrg: boolean; orgId?: string }>('/session')
    }

    async uploadMyAvatar(file: File) {
      cache.invalidate('profile')
      const formData = new FormData()
      formData.append('file', file)

      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

      const response = await fetch(`${this.baseUrl}/me/avatar`, {
        method: 'POST',
        body: formData,
        headers,
      })
      if (!response.ok) throw new Error(`Photo upload failed (HTTP ${response.status})`)
      return response.json() as Promise<{ ok: boolean; avatarUrl: string }>
    }

    async acceptInvite(code: string) {
      cache.invalidate()
      return this.request<{ ok: boolean; orgId: string; role: string; orgName: string }>(
        '/invites/accept',
        { method: 'POST', body: JSON.stringify({ code }) }
      )
    }

    /**
     * Public staff-invite lookup (no auth): organization name and role for an
     * invite code, so the registration page can say where the person is being
     * invited. Resolves to null for any invalid/expired/used code.
     */
    async previewInvite(code: string): Promise<{ orgName: string; role: string } | null> {
      try {
        const response = await fetch(`${this.baseUrl}/invites/preview/${encodeURIComponent(code)}`)
        if (!response.ok) return null
        const data = await response.json()
        return data?.ok ? { orgName: data.orgName, role: data.role } : null
      } catch {
        return null
      }
    }

    // ── Legal / Consent ──────────────────────────────────────────────────────

    /** Public — no auth required */
    async getLegalDocuments() {
      return this.request<{
        documents: Array<{
          type: string
          version: string
          effectiveAt: string
          titleRu: string
          requiresReacceptance: boolean
          path: string
        }>
      }>('/legal/documents')
    }

    async getUserConsents() {
      return this.request<{
        consents: Array<{
          consentType: string
          isAccepted: boolean
          needsReacceptance: boolean
          documentVersion: string | null
          currentVersion: string
          acceptedAt: string | null
          withdrawnAt: string | null
        }>
      }>('/legal/consents')
    }

    async acceptConsent(
      consentType: string,
      documentVersion: string,
      locale = 'ru',
      metadata?: Record<string, string>
    ) {
      return this.request<{ ok: boolean; id: string; acceptedAt: string }>('/legal/consents', {
        method: 'POST',
        body: JSON.stringify({ consentType, documentVersion, locale, metadata }),
      })
    }

    async withdrawConsent(consentType: string) {
      return this.request<{ ok: boolean; withdrawnAt: string }>('/legal/consents/withdraw', {
        method: 'POST',
        body: JSON.stringify({ consentType }),
      })
    }

    async checkRequiredConsents() {
      return this.request<{ allRequiredAccepted: boolean; missing: string[] }>(
        '/legal/consents/check'
      )
    }
  }
}
