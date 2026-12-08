import type { ApiCoreCtor } from '../core'
import type {
  ChildAttendance,
  ChildPlacement,
  Diagnostic,
  DiagnosticInput,
  JournalEntry,
  JournalInput,
} from '../types/childProfile'

export function withChildProfileApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class ChildProfileApi extends Base {
    async getChildPlacement(orgId: string, childId: string): Promise<ChildPlacement> {
      const res = await this.request<{ ok: boolean } & ChildPlacement>(
        `/orgs/${orgId}/children/${childId}/placement`
      )
      const { ok: _ok, ...placement } = res
      return placement
    }

    async setChildEnrollment(orgId: string, childId: string, enrolledAt: string | null) {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/children/${childId}/enrollment`, {
        method: 'PUT',
        body: JSON.stringify({ enrolledAt }),
      })
    }

    /** Set the classes a child's programme includes. Returns the organization's list, which grows with new ones. */
    async setChildProgram(orgId: string, childId: string, classes: string[]): Promise<string[]> {
      const res = await this.request<{ ok: boolean; catalog: string[] }>(
        `/orgs/${orgId}/children/${childId}/program`,
        { method: 'PUT', body: JSON.stringify({ classes }) }
      )
      return res.catalog
    }

    async setProgramClasses(orgId: string, classes: string[]): Promise<string[]> {
      const res = await this.request<{ ok: boolean; catalog: string[] }>(
        `/orgs/${orgId}/program-classes`,
        { method: 'PUT', body: JSON.stringify({ classes }) }
      )
      return res.catalog
    }

    async getChildAttendance(orgId: string, childId: string): Promise<ChildAttendance> {
      const res = await this.request<{ ok: boolean } & ChildAttendance>(
        `/orgs/${orgId}/children/${childId}/attendance`
      )
      return { days: res.days, vacation: res.vacation }
    }

    async getChildDiagnostics(orgId: string, childId: string): Promise<Diagnostic[]> {
      const res = await this.request<{ ok: boolean; items: Diagnostic[] }>(
        `/orgs/${orgId}/children/${childId}/diagnostics`
      )
      return res.items
    }

    async addChildDiagnostic(orgId: string, childId: string, input: DiagnosticInput) {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/children/${childId}/diagnostics`, {
        method: 'POST',
        body: JSON.stringify(input),
      })
    }

    async updateChildDiagnostic(
      orgId: string,
      childId: string,
      id: string,
      input: DiagnosticInput
    ) {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/children/${childId}/diagnostics/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      })
    }

    async deleteChildDiagnostic(orgId: string, childId: string, id: string) {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/children/${childId}/diagnostics/${id}`, {
        method: 'DELETE',
      })
    }

    async getChildJournal(orgId: string, childId: string): Promise<JournalEntry[]> {
      const res = await this.request<{ ok: boolean; items: JournalEntry[] }>(
        `/orgs/${orgId}/children/${childId}/journal`
      )
      return res.items
    }

    async addJournalEntry(orgId: string, childId: string, input: JournalInput) {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/children/${childId}/journal`, {
        method: 'POST',
        body: JSON.stringify(input),
      })
    }

    async updateJournalEntry(orgId: string, childId: string, id: string, input: JournalInput) {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/children/${childId}/journal/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      })
    }

    async deleteJournalEntry(orgId: string, childId: string, id: string) {
      await this.request<{ ok: boolean }>(`/orgs/${orgId}/children/${childId}/journal/${id}`, {
        method: 'DELETE',
      })
    }
  }
}
