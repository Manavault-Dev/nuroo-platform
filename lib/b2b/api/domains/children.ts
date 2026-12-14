import type { ApiCoreCtor } from '../core'
import { cache } from '../core'
import type {
  ActivityDay,
  ArchiveChildInput,
  ArchivedChild,
  ChildDetail,
  ChildIntakeForm,
  ChildSummary,
  ChildTask,
  ChildTaskResponse,
  Guardian,
  GuardianInput,
  ImportChildRow,
  ImportChildRowData,
  IntakeHistoryEntry,
  SpecialistNote,
} from '../types/children'

export function withChildrenApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class ChildrenApi extends Base {
    // Children
    async getChildren(orgId: string) {
      return this.cachedRequest<ChildSummary[]>(
        `/orgs/${orgId}/children`,
        `children:${orgId}`,
        'children'
      )
    }

    async getChildDetail(orgId: string, childId: string) {
      return this.cachedRequest<ChildDetail>(
        `/orgs/${orgId}/children/${childId}`,
        `child:${orgId}:${childId}`,
        'childDetail'
      )
    }

    async updateChildName(orgId: string, childId: string, fullName: string) {
      cache.invalidate(`children:${orgId}`)
      cache.invalidate(`child:${orgId}:${childId}`)
      return this.request<{ ok: boolean; profile: { fullName: string } }>(
        `/orgs/${orgId}/children/${childId}/profile`,
        {
          method: 'PATCH',
          body: JSON.stringify({ fullName }),
        }
      )
    }

    // The archive: a child who left is put away, never deleted, and can come back.
    async getArchivedChildren(orgId: string) {
      return this.request<{ children: ArchivedChild[] }>(`/orgs/${orgId}/children/archived`)
    }

    async archiveChild(orgId: string, childId: string, input: ArchiveChildInput) {
      cache.invalidate(`children:${orgId}`)
      cache.invalidate(`child:${orgId}:${childId}`)
      return this.request<{ ok: boolean; childId: string; canceledCharges: number; debt: number }>(
        `/orgs/${orgId}/children/${childId}/archive`,
        { method: 'POST', body: JSON.stringify(input) }
      )
    }

    /**
     * Delete an archived child for good (its payments stay). Not deleted, with the reason,
     * when it still owes or is no longer in the archive.
     */
    async deleteArchivedChild(orgId: string, childId: string) {
      cache.invalidate(`children:${orgId}`)
      return this.request<{
        deleted: string[]
        notDeleted: Array<{
          childId: string
          reason: 'not_found' | 'not_archived' | 'debt'
          debt?: number
        }>
      }>(`/orgs/${orgId}/children/archived/delete`, {
        method: 'POST',
        body: JSON.stringify({ childIds: [childId] }),
      })
    }

    async restoreChild(orgId: string, childId: string) {
      cache.invalidate(`children:${orgId}`)
      cache.invalidate(`child:${orgId}:${childId}`)
      return this.request<{
        ok: boolean
        childId: string
        parentReconnected: boolean
        groupsRestored: number
      }>(`/orgs/${orgId}/children/${childId}/restore`, { method: 'POST' })
    }

    async getTimeline(orgId: string, childId: string, days = 30) {
      return this.cachedRequest<{ days: ActivityDay[] }>(
        `/orgs/${orgId}/children/${childId}/timeline?days=${days}`,
        `timeline:${orgId}:${childId}:${days}`,
        'default'
      )
    }

    // Notes
    async getNotes(orgId: string, childId: string) {
      return this.cachedRequest<SpecialistNote[]>(
        `/orgs/${orgId}/children/${childId}/notes`,
        `notes:${orgId}:${childId}`,
        'default'
      )
    }

    async createNote(
      orgId: string,
      childId: string,
      text: string,
      tags?: string[],
      visibleToParent = true
    ) {
      cache.invalidate(`notes:${orgId}:${childId}`)
      return this.request<SpecialistNote>(`/orgs/${orgId}/children/${childId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ text, tags, visibleToParent }),
      })
    }

    // Child tasks (assignments from specialist to parent)
    async getChildTasks(orgId: string, childId: string) {
      return this.cachedRequest<{ tasks: ChildTask[] }>(
        `/orgs/${orgId}/children/${childId}/tasks`,
        `childTasks:${orgId}:${childId}`,
        'default'
      )
    }

    async createChildTask(
      orgId: string,
      childId: string,
      payload: { title: string; description?: string }
    ) {
      cache.invalidate(`childTasks:${orgId}:${childId}`)
      cache.invalidate(`child:${orgId}:${childId}`)
      return this.request<ChildTaskResponse>(`/orgs/${orgId}/children/${childId}/tasks`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    }

    async reviewChildTask(
      orgId: string,
      childId: string,
      taskId: string,
      payload: { grade: 'approved' | 'needs_revision'; feedback?: string }
    ) {
      cache.invalidate(`childTasks:${orgId}:${childId}`)
      cache.invalidate(`child:${orgId}:${childId}`)
      return this.request<{ ok: boolean; task: ChildTask }>(
        `/orgs/${orgId}/children/${childId}/tasks/${taskId}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      )
    }

    async createParentInvite(orgId: string) {
      cache.invalidate('invites')
      return this.request<{ ok: boolean; inviteCode: string; expiresAt: string }>(
        `/orgs/${orgId}/parent-invites`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        }
      )
    }

    // Child pre-registration + personalized invite (QR/link), org-admin only
    async createChild(
      orgId: string,
      data: {
        firstName: string
        lastName?: string
        dateOfBirth?: string
        gender?: 'male' | 'female' | 'other'
        branchId?: string | null
      }
    ) {
      cache.invalidate(`children:${orgId}`)
      return this.request<{ ok: boolean; child: { id: string; name: string } }>(
        `/orgs/${orgId}/children`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        }
      )
    }

    async reviewChildInviteClaim(orgId: string, childId: string, approve: boolean) {
      cache.invalidate(`children:${orgId}`)
      cache.invalidate(`child:${orgId}:${childId}`)
      return this.request<{ ok: boolean; status: 'pending' | 'claimed' }>(
        `/orgs/${orgId}/children/${childId}/invite/review`,
        {
          method: 'POST',
          body: JSON.stringify({ approve }),
        }
      )
    }

    async createChildInvite(
      orgId: string,
      childId: string,
      data?: {
        groupLabel?: string
        expectedParentName?: string
        relationship?: string
        contactPhone?: string
        contactEmail?: string
      }
    ) {
      // also covers the refusal "a parent is already connected": the profile is then stale
      cache.invalidate(`child:${orgId}:${childId}`)
      return this.request<{ ok: boolean; token: string; link: string }>(
        `/orgs/${orgId}/children/${childId}/invite`,
        {
          method: 'POST',
          body: JSON.stringify(data || {}),
        }
      )
    }

    async importChildrenPreview(orgId: string, file: File) {
      const formData = new FormData()
      formData.append('file', file)

      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/children/import/preview`, {
        method: 'POST',
        body: formData,
        headers,
      })

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new Error(error.error || error.message || 'Preview failed')
      }

      return response.json() as Promise<{
        ok: boolean
        totalRows: number
        validCount: number
        invalidCount: number
        rows: ImportChildRow[]
        planOk: boolean
        planError?: string
        maxImportable?: number
      }>
    }

    async importChildrenCommit(orgId: string, rows: ImportChildRowData[]) {
      cache.invalidate(`children:${orgId}`)
      return this.request<{
        ok: boolean
        created: { row: number; childId: string; childName: string; token: string; link: string }[]
        skipped: { row: number; error: string }[]
      }>(`/orgs/${orgId}/children/import/commit`, {
        method: 'POST',
        body: JSON.stringify({ rows }),
      })
    }

    async getChildInvite(orgId: string, childId: string) {
      return this.request<{
        ok: boolean
        invite: {
          token: string
          link: string
          status: 'pending' | 'claimed' | 'pending_review'
          groupLabel: string | null
          createdAt: unknown
          claimedAt: unknown
        } | null
      }>(`/orgs/${orgId}/children/${childId}/invite`)
    }

    // Parents & Connections
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getParents(orgId: string) {
      return this.cachedRequest<{ ok: boolean; parents: any[] }>(
        `/orgs/${orgId}/parents`,
        `parents:${orgId}`,
        'default'
      )
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getConnections(orgId: string) {
      return this.cachedRequest<{ ok: boolean; connections: any[]; count: number }>(
        `/orgs/${orgId}/connections`,
        `connections:${orgId}`,
        'default'
      )
    }

    async disconnectParent(orgId: string, parentUserId: string) {
      cache.invalidate(`connections:${orgId}`)
      cache.invalidate(`groups:${orgId}`)
      return this.request<{ ok: boolean; childrenUnlinked: number; groupsUpdated: number }>(
        `/orgs/${orgId}/connections/${encodeURIComponent(parentUserId)}`,
        { method: 'DELETE' }
      )
    }

    // ── Guardians ──────────────────────────────────────────────────────────────

    async getChildGuardians(orgId: string, childId: string): Promise<Guardian[]> {
      const res = await this.request<{ ok: boolean; guardians: Guardian[] }>(
        `/orgs/${orgId}/children/${childId}/guardians`
      )
      return res.guardians
    }

    async addChildGuardian(orgId: string, childId: string, data: GuardianInput): Promise<Guardian> {
      const res = await this.request<{ ok: boolean; guardian: Guardian }>(
        `/orgs/${orgId}/children/${childId}/guardians`,
        { method: 'POST', body: JSON.stringify(data) }
      )
      return res.guardian
    }

    async updateChildGuardian(
      orgId: string,
      childId: string,
      guardianId: string,
      data: Partial<GuardianInput>
    ): Promise<Guardian> {
      const res = await this.request<{ ok: boolean; guardian: Guardian }>(
        `/orgs/${orgId}/children/${childId}/guardians/${guardianId}`,
        { method: 'PATCH', body: JSON.stringify(data) }
      )
      return res.guardian
    }

    async deleteChildGuardian(orgId: string, childId: string, guardianId: string): Promise<void> {
      await this.request<void>(`/orgs/${orgId}/children/${childId}/guardians/${guardianId}`, {
        method: 'DELETE',
      })
    }

    // ── Intake form ────────────────────────────────────────────────────────────

    async getChildIntake(orgId: string, childId: string): Promise<ChildIntakeForm | null> {
      const res = await this.request<{ ok: boolean; intake: ChildIntakeForm | null }>(
        `/orgs/${orgId}/children/${childId}/intake`
      )
      return res.intake
    }

    async getChildIntakeHistory(orgId: string, childId: string): Promise<IntakeHistoryEntry[]> {
      const res = await this.request<{ ok: boolean; entries: IntakeHistoryEntry[] }>(
        `/orgs/${orgId}/children/${childId}/intake/history`
      )
      return res.entries
    }

    async saveChildIntake(
      orgId: string,
      childId: string,
      data: Partial<ChildIntakeForm>
    ): Promise<{ ok: boolean; updatedAt: string; isNew: boolean }> {
      return this.request(`/orgs/${orgId}/children/${childId}/intake`, {
        method: 'PUT',
        body: JSON.stringify(data),
      })
    }
  }
}
