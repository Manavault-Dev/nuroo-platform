export interface ActivityFeedItem {
  id: string
  type:
    | 'specialist_note'
    | 'parent_comment'
    | 'assignment_created'
    | 'assignment_completed'
    | 'assignment_reviewed'
    | 'progress_update'
    | 'intake_form_completed'
    | 'system_event'
  visibility: 'internal' | 'parent_visible'
  authorId: string
  authorRole: 'parent' | 'specialist' | 'admin' | 'org_admin' | 'system'
  authorName: string
  title?: string
  body: string
  relatedEntityType?: string
  relatedEntityId?: string
  /** Number of comments/replies on this feed item */
  commentCount?: number
  /** True when at least one parent has replied to this item */
  hasParentComment?: boolean
  /** ISO string of the most recent parent comment */
  lastParentCommentAt?: string
  /** Contains current user id when this item is unread for the signed-in user */
  unreadBy?: string[]
  metadata?: {
    conversationId?: string
    messageId?: string
    specialistId?: string
    [key: string]: unknown
  }
  createdAt: string
  updatedAt: string
}

export interface ActivityComment {
  id: string
  feedItemId: string
  authorId: string
  authorRole: 'parent' | 'specialist' | 'admin' | 'org_admin'
  authorName: string
  body: string
  visibility: 'internal' | 'parent_visible'
  createdAt: string
}

export interface NotificationItem {
  id: string
  type: string
  category: string
  title: string
  body: string
  read: boolean
  createdAt: string | Date | null
  metadata?: {
    childId?: string
    taskId?: string
    orgId?: string
    deepLink?: string
    specialistId?: string
    parentId?: string
  }
}

export interface ActivityFeedResponse {
  items: ActivityFeedItem[]
  nextCursor?: string
}

export interface NotificationPreferences {
  allEnabled: boolean
  pushEnabled: boolean
  inAppEnabled: boolean
  categories: {
    assignments: boolean
    messages: boolean
    reminders: boolean
    progressUpdates: boolean
    organizationUpdates: boolean
    billingUpdates: boolean
  }
}
