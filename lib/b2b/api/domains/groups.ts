import type { ApiCoreCtor } from '../core'
import type { GroupCandidate } from '../types/children'
import { cache } from '../core'

export function withGroupsApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class GroupsApi extends Base {
    // Groups
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getGroups(orgId: string) {
      return this.cachedRequest<{ ok: boolean; groups: any[]; count: number }>(
        `/orgs/${orgId}/groups`,
        `groups:${orgId}`,
        'default'
      )
    }

    async getReports(orgId: string, days = 30) {
      return this.cachedRequest<{
        ok: boolean
        days: number
        childCompletion: Array<{
          childId: string
          childName: string
          parentName: string | null
          totalTasks: number
          completedTasks: number
          percent: number
        }>
        groupCompletion: Array<{
          groupId: string
          groupName: string
          totalTasks: number
          completedTasks: number
          percent: number
          childCount: number
          specialistName?: string
          ownerId?: string
        }>
        parentActivity: Array<{
          parentUserId: string
          parentName: string
          completedLast7: number
          completedLast30: number
        }>
        topParents: Array<{
          parentUserId: string
          parentName: string
          completedLast7: number
          completedLast30: number
        }>
        lowActivity: Array<{
          parentUserId: string
          parentName: string
          completedLast7: number
          completedLast30: number
        }>
        contentActivity: {
          totalCompleted: number
          completedLast7Days: number
          completedLast30Days: number
          byChild: Array<{ childId: string; count: number }>
        }
      }>(`/orgs/${orgId}/reports?days=${days}`, `reports:${orgId}:${days}`, 'reports')
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async createGroup(orgId: string, name: string, description?: string, color?: string) {
      cache.invalidate(`groups:${orgId}`)
      return this.request<{ ok: boolean; group: any }>(`/orgs/${orgId}/groups`, {
        method: 'POST',
        body: JSON.stringify({ name, description, color }),
      })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getGroup(orgId: string, groupId: string, ownerId?: string) {
      const query = ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : ''
      const cacheKey = ownerId
        ? `group:${orgId}:${groupId}:${ownerId}`
        : `group:${orgId}:${groupId}`
      return this.cachedRequest<{ ok: boolean; group: any }>(
        `/orgs/${orgId}/groups/${groupId}${query}`,
        cacheKey,
        'default'
      )
    }

    async updateGroup(
      orgId: string,
      groupId: string,
      updates: { name?: string; description?: string; color?: string }
    ) {
      cache.invalidate(`groups:${orgId}`)
      cache.invalidate(`group:${orgId}:${groupId}`)
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/groups/${groupId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
    }

    async deleteGroup(orgId: string, groupId: string) {
      cache.invalidate(`groups:${orgId}`)
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/groups/${groupId}`, { method: 'DELETE' })
    }

    /** The centre's children that can be put in a group (those in it marked). */
    async getGroupCandidates(orgId: string, groupId: string, ownerId?: string) {
      const query = ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : ''
      return this.request<{ children: GroupCandidate[] }>(
        `/orgs/${orgId}/groups/${groupId}/candidates${query}`
      )
    }

    /** Puts children in a group, with or without a connected parent. */
    async addChildrenToGroup(orgId: string, groupId: string, childIds: string[], ownerId?: string) {
      cache.invalidate(`group:${orgId}:${groupId}`)
      cache.invalidate(`groups:${orgId}`)
      return this.request<{ ok: boolean; added: number }>(
        `/orgs/${orgId}/groups/${groupId}/children`,
        { method: 'POST', body: JSON.stringify({ childIds, ...(ownerId ? { ownerId } : {}) }) }
      )
    }

    /** Takes a child out of a group; it stays at the centre. */
    async removeChildFromGroup(orgId: string, groupId: string, childId: string, ownerId?: string) {
      cache.invalidate(`group:${orgId}:${groupId}`)
      cache.invalidate(`groups:${orgId}`)
      const query = ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : ''
      return this.request<{ ok: boolean; removed: boolean }>(
        `/orgs/${orgId}/groups/${groupId}/children/${encodeURIComponent(childId)}${query}`,
        { method: 'DELETE' }
      )
    }

    async assignGroupTasks(
      orgId: string,
      groupId: string,
      contentTaskIds: string[],
      dueDate?: string | null,
      ownerId?: string,
      contentRoadmapIds?: string[]
    ) {
      const url = ownerId
        ? `/orgs/${orgId}/groups/${groupId}/assign?ownerId=${encodeURIComponent(ownerId)}`
        : `/orgs/${orgId}/groups/${groupId}/assign`
      cache.invalidate(`groupAssignments:${orgId}:${groupId}`)
      cache.invalidate(`groups:${orgId}`)
      return this.request<{
        ok: boolean
        tasksCreated: number
        childCount: number
        taskCount: number
      }>(url, {
        method: 'POST',
        body: JSON.stringify({
          contentTaskIds,
          contentRoadmapIds: contentRoadmapIds ?? [],
          dueDate: dueDate ?? null,
        }),
      })
    }

    async getGroupAssignment(
      orgId: string,
      groupId: string,
      assignmentId: string,
      ownerId?: string
    ) {
      const query = ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : ''
      const cacheKey = `groupAssignment:${orgId}:${assignmentId}`
      return this.cachedRequest<{
        ok: boolean
        assignment: {
          id: string
          groupId: string
          groupName: string
          ownerId: string
          title: string
          description: string | null
          dueDate: string | null
          taskTitles: string[]
          contentTaskIds: string[]
          contentRoadmapIds: string[]
          roadmapNames: string[]
          roadmaps: { id: string; name: string; taskTitles: string[]; taskIds?: string[] }[]
          childCount: number
          status: 'active' | 'closed'
          assignedAt: string | null
          submissions: Array<{
            childId: string
            childName: string
            age?: number
            tasks: Array<{
              taskId: string
              title: string
              submissionText: string | null
              fileUrl: string | null
              submittedAt: string | null
            }>
            status: 'pending' | 'submitted' | 'graded'
            submittedAt: string | null
            grade: 'approved' | 'needs_revision' | null
            feedback: string | null
            feedbackAt: string | null
          }>
        }
      }>(
        `/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}${query}`,
        cacheKey,
        'assignment'
      )
    }

    async updateGroupAssignment(
      orgId: string,
      groupId: string,
      assignmentId: string,
      updates: {
        status?: 'active' | 'closed'
        dueDate?: string | null
        title?: string
        description?: string | null
      }
    ) {
      cache.invalidate(`groupAssignments:${orgId}:${groupId}`)
      cache.invalidate(`groupAssignment:${orgId}:${assignmentId}`)
      return this.request<{ ok: boolean }>(
        `/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}`,
        { method: 'PATCH', body: JSON.stringify(updates) }
      )
    }

    async deleteGroupAssignment(orgId: string, groupId: string, assignmentId: string) {
      cache.invalidate(`groupAssignments:${orgId}:${groupId}`)
      cache.invalidate(`groupAssignment:${orgId}:${assignmentId}`)
      cache.invalidate(`groups:${orgId}`)
      return this.request<{ ok: boolean }>(
        `/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}`,
        { method: 'DELETE' }
      )
    }

    async getAssignmentComments(orgId: string, groupId: string, assignmentId: string) {
      return this.request<{
        ok: boolean
        comments: Array<{
          id: string
          authorId: string
          authorName: string
          authorRole: string
          text: string
          createdAt: string | null
        }>
      }>(`/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}/comments`)
    }

    async addAssignmentComment(orgId: string, groupId: string, assignmentId: string, text: string) {
      return this.request<{
        ok: boolean
        comment: { id: string; authorName: string; text: string; createdAt: string }
      }>(`/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      })
    }

    async reviewSubmission(
      orgId: string,
      groupId: string,
      assignmentId: string,
      childId: string,
      data: { grade: 'approved' | 'needs_revision'; feedback?: string }
    ) {
      cache.invalidate(`groupAssignment:${orgId}:${assignmentId}`)
      return this.request<{ ok: boolean; childId: string; grade: string }>(
        `/orgs/${orgId}/groups/${groupId}/assignments/${assignmentId}/submissions/${childId}`,
        { method: 'PATCH', body: JSON.stringify(data) }
      )
    }

    async getGroupAssignments(orgId: string, groupId: string, ownerId?: string) {
      const url = ownerId
        ? `/orgs/${orgId}/groups/${groupId}/assignments?ownerId=${encodeURIComponent(ownerId)}`
        : `/orgs/${orgId}/groups/${groupId}/assignments`
      return this.cachedRequest<{
        ok: boolean
        assignments: Array<{
          id: string
          groupId: string
          groupName: string
          title: string
          taskTitles: string[]
          contentTaskIds: string[]
          contentRoadmapIds: string[]
          roadmapNames: string[]
          childCount: number
          tasksCreated: number
          assignedBy: string
          assignedAt: string | null
        }>
        count: number
      }>(url, `groupAssignments:${orgId}:${groupId}`, 'default')
    }
  }
}
