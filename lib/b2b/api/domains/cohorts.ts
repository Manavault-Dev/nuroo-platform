import type { ApiCoreCtor } from '../core'

export function withCohortsApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class CohortsApi extends Base {
    // ── Cohorts ───────────────────────────────────────────────────────────────

    async getCohorts(orgId: string, params?: { branchId?: string }) {
      const qs = params?.branchId ? `?branchId=${encodeURIComponent(params.branchId)}` : ''
      return this.request<{ ok: boolean; cohorts: any[] }>(`/orgs/${orgId}/cohorts${qs}`)
    }

    async getCohort(orgId: string, cohortId: string) {
      return this.request<{ ok: boolean; cohort: any }>(`/orgs/${orgId}/cohorts/${cohortId}`)
    }

    async createCohort(orgId: string, body: Record<string, unknown>) {
      return this.request<{ ok: boolean; cohort: any }>(`/orgs/${orgId}/cohorts`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
    }

    async updateCohort(orgId: string, cohortId: string, body: Record<string, unknown>) {
      return this.request<{ ok: boolean; cohort: any }>(`/orgs/${orgId}/cohorts/${cohortId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      })
    }

    async uploadCohortCover(orgId: string, cohortId: string, file: File): Promise<string> {
      const formData = new FormData()
      formData.append('cover', file)

      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/cohorts/${cohortId}/cover`, {
        method: 'POST',
        body: formData,
        headers,
      })
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new Error(err.error || 'Upload failed')
      }
      const data = (await response.json()) as { ok: boolean; coverUrl: string }
      return data.coverUrl
    }

    async deleteCohort(orgId: string, cohortId: string) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/cohorts/${cohortId}`, {
        method: 'DELETE',
      })
    }

    async hardDeleteCohort(orgId: string, cohortId: string) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/cohorts/${cohortId}?force=true`, {
        method: 'DELETE',
      })
    }

    async getCohortSessions(orgId: string, cohortId: string) {
      return this.request<{ ok: boolean; sessions: any[] }>(
        `/orgs/${orgId}/cohorts/${cohortId}/sessions`
      )
    }

    async createCohortSession(orgId: string, cohortId: string, body: Record<string, unknown>) {
      return this.request<{ ok: boolean; session: any }>(
        `/orgs/${orgId}/cohorts/${cohortId}/sessions`,
        { method: 'POST', body: JSON.stringify(body) }
      )
    }

    async updateCohortSession(
      orgId: string,
      cohortId: string,
      sessionId: string,
      body: Record<string, unknown>
    ) {
      return this.request<{ ok: boolean; session: any }>(
        `/orgs/${orgId}/cohorts/${cohortId}/sessions/${sessionId}`,
        { method: 'PATCH', body: JSON.stringify(body) }
      )
    }

    async deleteCohortSession(orgId: string, cohortId: string, sessionId: string) {
      return this.request<{ ok: boolean }>(
        `/orgs/${orgId}/cohorts/${cohortId}/sessions/${sessionId}`,
        { method: 'DELETE' }
      )
    }

    async getCohortParticipants(orgId: string, cohortId: string) {
      return this.request<{ ok: boolean; participants: any[] }>(
        `/orgs/${orgId}/cohorts/${cohortId}/participants`
      )
    }

    async addCohortParticipant(orgId: string, cohortId: string, body: Record<string, unknown>) {
      return this.request<{ ok: boolean; participant: any }>(
        `/orgs/${orgId}/cohorts/${cohortId}/participants`,
        { method: 'POST', body: JSON.stringify(body) }
      )
    }

    async updateCohortParticipant(
      orgId: string,
      cohortId: string,
      participantId: string,
      body: Record<string, unknown>
    ) {
      return this.request<{ ok: boolean; participant: any }>(
        `/orgs/${orgId}/cohorts/${cohortId}/participants/${participantId}`,
        { method: 'PATCH', body: JSON.stringify(body) }
      )
    }

    async getCohortAttendance(orgId: string, cohortId: string, sessionId: string) {
      return this.request<{ ok: boolean; attendance: any[] }>(
        `/orgs/${orgId}/cohorts/${cohortId}/sessions/${sessionId}/attendance`
      )
    }

    async saveCohortAttendance(
      orgId: string,
      cohortId: string,
      sessionId: string,
      records: Array<{ childId: string; status: 'present' | 'absent' | 'late' }>
    ) {
      return this.request<{ ok: boolean; count: number }>(
        `/orgs/${orgId}/cohorts/${cohortId}/sessions/${sessionId}/attendance`,
        { method: 'POST', body: JSON.stringify({ records }) }
      )
    }
  }
}
