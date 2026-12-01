import type { ApiCoreCtor } from '../core'
import { cache } from '../core'
import type {
  ActivityComment,
  ActivityFeedItem,
  ActivityFeedResponse,
  NotificationItem,
  NotificationPreferences,
} from '../types/feed'

export function withFeedApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class FeedApi extends Base {
    // ── Notifications ─────────────────────────────────────────────────────────
    async getNotifications(options: { limit?: number; unreadOnly?: boolean } = {}) {
      const qs = new URLSearchParams()
      if (options.limit) qs.set('limit', String(options.limit))
      if (options.unreadOnly) qs.set('unreadOnly', 'true')
      return this.cachedRequest<{ notifications: NotificationItem[] }>(
        `/api/notifications?${qs}`,
        `notifications:${qs.toString()}`,
        'notifications'
      )
    }

    async getUnreadCount() {
      return this.cachedRequest<{ count: number }>(
        '/api/notifications/unread-count',
        'notifications:unread',
        'unreadCount'
      )
    }

    async markNotificationRead(id: string) {
      cache.invalidate('notifications:')
      return this.request<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'PATCH' })
    }

    async markAllNotificationsRead() {
      cache.invalidate('notifications:')
      return this.request<{ ok: boolean; updated: number }>('/api/notifications/read-all', {
        method: 'PATCH',
      })
    }

    async getNotificationPreferences() {
      return this.request<{ preferences: NotificationPreferences }>(
        '/api/notifications/preferences'
      )
    }

    async updateNotificationPreferences(prefs: Partial<NotificationPreferences>) {
      return this.request<{ ok: boolean }>('/api/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify(prefs),
      })
    }

    // Activity Feed
    async listActivityFeed(
      orgId: string,
      childId: string,
      filters?: { type?: string; visibility?: string }
    ): Promise<ActivityFeedItem[]> {
      const qs = new URLSearchParams()
      if (filters?.type) qs.set('type', filters.type)
      if (filters?.visibility) qs.set('visibility', filters.visibility)
      const query = qs.toString() ? `?${qs}` : ''
      const response = await this.request<ActivityFeedItem[] | ActivityFeedResponse>(
        `/orgs/${orgId}/children/${childId}/feed${query}`
      )

      return Array.isArray(response) ? response : response.items
    }

    async createActivityFeedItem(
      orgId: string,
      childId: string,
      data: {
        type: string
        body: string
        title?: string
        visibility: 'internal' | 'parent_visible'
      }
    ): Promise<ActivityFeedItem> {
      return this.request<ActivityFeedItem>(`/orgs/${orgId}/children/${childId}/feed`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    }

    async updateActivityFeedItem(
      orgId: string,
      childId: string,
      feedItemId: string,
      data: Partial<ActivityFeedItem>
    ): Promise<ActivityFeedItem> {
      return this.request<ActivityFeedItem>(
        `/orgs/${orgId}/children/${childId}/feed/${feedItemId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(data),
        }
      )
    }

    async deleteActivityFeedItem(
      orgId: string,
      childId: string,
      feedItemId: string
    ): Promise<void> {
      await this.request<void>(`/orgs/${orgId}/children/${childId}/feed/${feedItemId}`, {
        method: 'DELETE',
      })
    }

    async listFeedComments(
      orgId: string,
      childId: string,
      feedItemId: string
    ): Promise<ActivityComment[]> {
      return this.request<ActivityComment[]>(
        `/orgs/${orgId}/children/${childId}/feed/${feedItemId}/comments`
      )
    }

    async addFeedComment(
      orgId: string,
      childId: string,
      feedItemId: string,
      body: string,
      visibility: 'internal' | 'parent_visible'
    ): Promise<ActivityComment> {
      return this.request<ActivityComment>(
        `/orgs/${orgId}/children/${childId}/feed/${feedItemId}/comments`,
        { method: 'POST', body: JSON.stringify({ body, visibility }) }
      )
    }

    async markActivityFeedRead(
      orgId: string,
      childId: string,
      feedItemIds: string[]
    ): Promise<{ marked: number }> {
      return this.request<{ marked: number }>(`/orgs/${orgId}/children/${childId}/feed/read`, {
        method: 'PATCH',
        body: JSON.stringify({ feedItemIds }),
      })
    }

    /** Reply to a parent message inside a legacy conversation (so parent sees it in mobile app) */
    async sendConversationReply(conversationId: string, text: string): Promise<void> {
      await this.request<{ ok: boolean }>(`/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      })
    }
  }
}
