import type { ApiCoreCtor } from '../core'
import { cache } from '../core'
import type { ImprovedInstructionResult } from '../types/content'

export function withContentApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class ContentApi extends Base {
    // Admin: Content
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getTasks() {
      return this.cachedRequest<{ ok: boolean; tasks: any[]; count: number }>(
        '/admin/content/tasks',
        'admin:tasks',
        'default'
      )
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async createTask(task: any) {
      cache.invalidate('admin:tasks')
      return this.request<{ ok: boolean; task: any }>('/admin/content/tasks', {
        method: 'POST',
        body: JSON.stringify(task),
      })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async updateTask(taskId: string, updates: any) {
      cache.invalidate('admin:tasks')
      return this.request<{ ok: boolean; task: any }>(`/admin/content/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
    }

    async deleteTask(taskId: string) {
      cache.invalidate('admin:tasks')
      return this.request<{ ok: boolean }>(`/admin/content/tasks/${taskId}`, { method: 'DELETE' })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getRoadmaps() {
      return this.cachedRequest<{ ok: boolean; roadmaps: any[]; count: number }>(
        '/admin/content/roadmaps',
        'admin:roadmaps',
        'default'
      )
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async createRoadmap(roadmap: any) {
      cache.invalidate('admin:roadmaps')
      return this.request<{ ok: boolean; roadmap: any }>('/admin/content/roadmaps', {
        method: 'POST',
        body: JSON.stringify(roadmap),
      })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async updateRoadmap(roadmapId: string, updates: any) {
      cache.invalidate('admin:roadmaps')
      return this.request<{ ok: boolean; roadmap: any }>(`/admin/content/roadmaps/${roadmapId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
    }

    async deleteRoadmap(roadmapId: string) {
      cache.invalidate('admin:roadmaps')
      return this.request<{ ok: boolean }>(`/admin/content/roadmaps/${roadmapId}`, {
        method: 'DELETE',
      })
    }

    // Org content (tasks & roadmaps for parents by org code)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getOrgContentTasks(orgId: string) {
      return this.cachedRequest<{ ok: boolean; tasks: any[]; count: number }>(
        `/orgs/${orgId}/content/tasks`,
        `orgContent:tasks:${orgId}`,
        'default'
      )
    }

    async getOrgContentTask(orgId: string, taskId: string) {
      return this.cachedRequest<{ ok: boolean; task: any }>(
        `/orgs/${orgId}/content/tasks/${taskId}`,
        `orgContent:task:${orgId}:${taskId}`,
        'default'
      )
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async createOrgContentTask(orgId: string, task: any) {
      cache.invalidate(`orgContent:tasks:${orgId}`)
      return this.request<{ ok: boolean; task: any }>(`/orgs/${orgId}/content/tasks`, {
        method: 'POST',
        body: JSON.stringify(task),
      })
    }

    /** Upload media file and create org task in one request. */
    async uploadOrgTaskMedia(
      orgId: string,
      file: File,
      options: {
        title: string
        description?: string
        category?: string
        difficulty?: 'easy' | 'medium' | 'hard'
        estimatedDuration?: number
        ageRange?: { min: number; max: number }
        instructions?: string[]
      }
    ) {
      const formData = new FormData()
      formData.append('title', options.title)
      if (options.description) formData.append('description', options.description)
      if (options.category) formData.append('category', options.category)
      if (options.difficulty) formData.append('difficulty', options.difficulty)
      if (options.estimatedDuration != null)
        formData.append('estimatedDuration', options.estimatedDuration.toString())
      if (options.ageRange) {
        formData.append('ageRangeMin', options.ageRange.min.toString())
        formData.append('ageRangeMax', options.ageRange.max.toString())
      }
      if (options.instructions?.length)
        formData.append('instructions', JSON.stringify(options.instructions))
      formData.append('media', file)
      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/content/tasks/upload`, {
        method: 'POST',
        body: formData,
        headers,
      })
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new Error(err.error || err.message || 'Upload failed')
      }
      cache.invalidate(`orgContent:tasks:${orgId}`)
      return response.json()
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async updateOrgContentTask(orgId: string, taskId: string, updates: any) {
      cache.invalidate(`orgContent:tasks:${orgId}`)
      return this.request<{ ok: boolean; task: any }>(`/orgs/${orgId}/content/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
    }

    async deleteOrgContentTask(orgId: string, taskId: string) {
      cache.invalidate(`orgContent:tasks:${orgId}`)
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/content/tasks/${taskId}`, {
        method: 'DELETE',
      })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getOrgContentRoadmaps(orgId: string) {
      return this.cachedRequest<{ ok: boolean; roadmaps: any[]; count: number }>(
        `/orgs/${orgId}/content/roadmaps`,
        `orgContent:roadmaps:${orgId}`,
        'default'
      )
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async createOrgContentRoadmap(orgId: string, roadmap: any) {
      cache.invalidate(`orgContent:roadmaps:${orgId}`)
      return this.request<{ ok: boolean; roadmap: any }>(`/orgs/${orgId}/content/roadmaps`, {
        method: 'POST',
        body: JSON.stringify(roadmap),
      })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async updateOrgContentRoadmap(orgId: string, roadmapId: string, updates: any) {
      cache.invalidate(`orgContent:roadmaps:${orgId}`)
      return this.request<{ ok: boolean; roadmap: any }>(
        `/orgs/${orgId}/content/roadmaps/${roadmapId}`,
        { method: 'PATCH', body: JSON.stringify(updates) }
      )
    }

    async deleteOrgContentRoadmap(orgId: string, roadmapId: string) {
      cache.invalidate(`orgContent:roadmaps:${orgId}`)
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/content/roadmaps/${roadmapId}`, {
        method: 'DELETE',
      })
    }

    async uploadTaskMedia(
      file: File,
      title: string,
      options?: {
        description?: string
        category?: string
        difficulty?: 'easy' | 'medium' | 'hard'
        estimatedDuration?: number
        ageRange?: { min: number; max: number }
        instructions?: string[]
        taskId?: string
      }
    ) {
      const formData = new FormData()

      // Fields first, then file
      formData.append('title', title)
      if (options?.description) formData.append('description', options.description)
      if (options?.category) formData.append('category', options.category)
      if (options?.difficulty) formData.append('difficulty', options.difficulty)
      if (options?.estimatedDuration)
        formData.append('estimatedDuration', options.estimatedDuration.toString())
      if (options?.ageRange) {
        formData.append('ageRangeMin', options.ageRange.min.toString())
        formData.append('ageRangeMax', options.ageRange.max.toString())
      }
      if (options?.instructions?.length)
        formData.append('instructions', JSON.stringify(options.instructions))
      formData.append('media', file)

      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

      const url = `${this.baseUrl}/admin/content/tasks/upload${options?.taskId ? `?taskId=${options.taskId}` : ''}`
      const response = await fetch(url, { method: 'POST', body: formData, headers })

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new Error(error.error || error.details || 'Upload failed')
      }

      cache.invalidate('admin:tasks')
      return response.json()
    }

    async improveInstruction(data: {
      roughText: string
      language: 'ru' | 'en' | 'ky'
      context?: {
        title?: string
        category?: string
        ageMin?: number
        ageMax?: number
      }
    }) {
      return this.request<{ ok: boolean; result: ImprovedInstructionResult }>(
        '/api/specialist/ai/improve-instruction',
        {
          method: 'POST',
          body: JSON.stringify(data),
        }
      )
    }

    // ── AI Reports ────────────────────────────────────────────────────────────

    async generateAIReport(params: {
      orgId: string
      childId: string
      periodStart: string
      periodEnd: string
      specialistType:
        | 'speech_therapist'
        | 'psychologist'
        | 'aba_specialist'
        | 'defectologist'
        | 'ot_specialist'
      language: 'ru' | 'en' | 'ky'
      selectedMetrics: Record<string, string[]>
      additionalNotes?: string
      childName: string
      childAge?: number
    }) {
      const { orgId, childId, ...body } = params
      return this.request<{ ok: boolean; childId: string; text: string }>(
        `/orgs/${orgId}/children/${childId}/ai-reports/generate`,
        { method: 'POST', body: JSON.stringify(body) }
      )
    }

    async saveAIReport(params: {
      orgId: string
      childId: string
      periodStart: string
      periodEnd: string
      specialistType:
        | 'speech_therapist'
        | 'psychologist'
        | 'aba_specialist'
        | 'defectologist'
        | 'ot_specialist'
      language: 'ru' | 'en' | 'ky'
      selectedMetrics: Record<string, string[]>
      additionalNotes?: string
      aiGeneratedText: string
      finalText: string
      status: 'draft' | 'sent'
    }) {
      const { orgId, childId, ...body } = params
      cache.invalidate(`aiReports:${orgId}:${childId}`)
      return this.request<{ ok: boolean; reportId: string }>(
        `/orgs/${orgId}/children/${childId}/ai-reports`,
        { method: 'POST', body: JSON.stringify(body) }
      )
    }

    async listAIReports(orgId: string, childId: string) {
      return this.cachedRequest<{ ok: boolean; reports: any[] }>(
        `/orgs/${orgId}/children/${childId}/ai-reports`,
        `aiReports:${orgId}:${childId}`,
        'default'
      )
    }
  }
}
