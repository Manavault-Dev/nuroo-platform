import type { ApiCoreCtor } from '../core'
import { ApiError } from '../core'
import type {
  CreateOrgPostInput,
  OrgPost,
  OrgPostPage,
  PhotoConsents,
  PhotoEligibility,
  PostEngagement,
  ReplyMessage,
  ReplyThread,
} from '../../orgPosts'

export function withNewsApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class NewsApi extends Base {
    // News for parents (organization / group / one child)
    async listOrgPosts(orgId: string, opts: { cursor?: string | null; limit?: number } = {}) {
      const qs = new URLSearchParams()
      if (opts.limit) qs.set('limit', String(opts.limit))
      if (opts.cursor) qs.set('cursor', opts.cursor)
      const query = qs.toString()
      return this.request<OrgPostPage>(`/orgs/${orgId}/posts${query ? `?${query}` : ''}`)
    }

    async createOrgPost(orgId: string, input: CreateOrgPostInput) {
      return this.request<OrgPost>(`/orgs/${orgId}/posts`, {
        method: 'POST',
        body: JSON.stringify(input),
      })
    }

    async updateOrgPost(
      orgId: string,
      postId: string,
      patch: { title?: string | null; body?: string }
    ) {
      return this.request<OrgPost>(`/orgs/${orgId}/posts/${postId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
    }

    async deleteOrgPost(orgId: string, postId: string) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/posts/${postId}`, { method: 'DELETE' })
    }

    async getPostEngagement(orgId: string, postId: string) {
      return this.request<PostEngagement>(`/orgs/${orgId}/posts/${postId}/engagement`)
    }

    // Private replies from families
    async listReplyThreads(orgId: string, postId: string) {
      return this.request<{ threads: ReplyThread[] }>(`/orgs/${orgId}/posts/${postId}/threads`)
    }

    async getReplyThread(orgId: string, postId: string, parentUid: string) {
      return this.request<{ messages: ReplyMessage[] }>(
        `/orgs/${orgId}/posts/${postId}/threads/${parentUid}`
      )
    }

    async sendReply(orgId: string, postId: string, parentUid: string, body: string) {
      return this.request<ReplyMessage>(
        `/orgs/${orgId}/posts/${postId}/threads/${parentUid}/messages`,
        { method: 'POST', body: JSON.stringify({ body }) }
      )
    }

    async markReplyThreadRead(orgId: string, postId: string, parentUid: string) {
      return this.request<{ ok: boolean }>(
        `/orgs/${orgId}/posts/${postId}/threads/${parentUid}/read`,
        { method: 'POST' }
      )
    }

    // Photos in news for parents
    async uploadPostPhoto(orgId: string, file: File) {
      const formData = new FormData()
      formData.append('photo', file)

      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/posts/media`, {
        method: 'POST',
        body: formData,
        headers,
        cache: 'no-store',
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new ApiError(error.error || 'Upload failed', response.status, error.code)
      }
      return response.json() as Promise<{ mediaId: string; width: number; height: number }>
    }

    /** Starts a chunked video upload. */
    async startPostVideo(
      orgId: string,
      input: { size: number; mime: string; width?: number; height?: number; duration?: number }
    ) {
      return this.request<{ uploadId: string; chunkSize: number; totalChunks: number }>(
        `/orgs/${orgId}/posts/video`,
        { method: 'POST', body: JSON.stringify(input) }
      )
    }

    async uploadPostVideoChunk(orgId: string, uploadId: string, index: number, part: Blob) {
      if (!this.token) await this.resolveToken(false)
      const headers = new Headers({ 'Content-Type': 'application/octet-stream' })
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
      const response = await fetch(
        `${this.baseUrl}/orgs/${orgId}/posts/video/${uploadId}/chunks/${index}`,
        { method: 'POST', body: part, headers, cache: 'no-store' }
      )
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new ApiError(error.error || 'Upload failed', response.status, error.code)
      }
    }

    /** Joins the parts; the poster frame (a JPEG) travels with this step. */
    async finishPostVideo(orgId: string, uploadId: string, poster: Blob | null) {
      const formData = new FormData()
      if (poster) formData.append('poster', poster, 'poster.jpg')
      if (!this.token) await this.resolveToken(false)
      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/posts/video/${uploadId}/finish`, {
        method: 'POST',
        body: formData,
        headers,
        cache: 'no-store',
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new ApiError(error.error || 'Upload failed', response.status, error.code)
      }
      return response.json() as Promise<{ mediaId: string; width: number; height: number }>
    }

    async cancelPostVideo(orgId: string, uploadId: string) {
      await this.request(`/orgs/${orgId}/posts/video/${uploadId}`, { method: 'DELETE' }).catch(
        () => undefined
      )
    }

    async getPhotoEligibility(
      orgId: string,
      audience: CreateOrgPostInput['audience']
    ): Promise<PhotoEligibility> {
      return this.request<PhotoEligibility>(`/orgs/${orgId}/posts/photo-eligibility`, {
        method: 'POST',
        body: JSON.stringify({ audience }),
      })
    }

    async listPhotoConsents(orgId: string) {
      return this.request<PhotoConsents>(`/orgs/${orgId}/photo-consents`)
    }

    async setPhotoConsent(orgId: string, childId: string, granted: boolean) {
      return this.request<{ ok: boolean; granted: boolean }>(
        `/orgs/${orgId}/children/${childId}/photo-consent`,
        { method: 'PUT', body: JSON.stringify({ granted }) }
      )
    }

    // Images need the user's login, so a plain <img src> cannot load them: fetch
    // the bytes with the token and hand the page a local object URL.
    private blobUrls = new Map<string, Promise<string>>()

    /** Forget fetched pictures — call when a different person signs in. */
    clearBlobCache() {
      for (const pending of this.blobUrls.values()) {
        void pending.then((url) => URL.revokeObjectURL(url)).catch(() => undefined)
      }
      this.blobUrls.clear()
    }

    fetchImageUrl(endpoint: string): Promise<string> {
      const cached = this.blobUrls.get(endpoint)
      if (cached) return cached

      const load = async (retryAuth: boolean): Promise<string> => {
        if (!this.token) await this.resolveToken(false)
        const headers = new Headers()
        if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
        const response = await fetch(`${this.baseUrl}${endpoint}`, { headers, cache: 'no-store' })
        if (response.status === 401 && retryAuth && this.tokenProvider) {
          await this.resolveToken(true)
          return load(false)
        }
        if (!response.ok) throw new ApiError('Image failed to load', response.status)
        return URL.createObjectURL(await response.blob())
      }

      const pending = load(true)
      this.blobUrls.set(endpoint, pending)
      // A failed fetch must not be remembered: the next render may retry.
      pending.catch(() => this.blobUrls.delete(endpoint))
      return pending
    }

    /** A post photo as seen by staff (the uploader, or an admin). */
    postPhotoUrl(orgId: string, mediaId: string, size: 'thumb' | 'full') {
      return this.fetchImageUrl(`/orgs/${orgId}/posts/media/${mediaId}?size=${size}`)
    }
  }
}
