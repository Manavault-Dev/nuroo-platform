// ── Notification Types ────────────────────────────────────────────────────────

export type NotificationType =
  | 'task_assigned' // parent ← specialist created task for child
  | 'task_reviewed' // parent ← specialist reviewed / commented on submission
  | 'task_completed' // specialist ← parent completed task
  | 'homework_submitted' // specialist ← parent submitted homework
  | 'assignment_reminder' // parent ← pending task reminder
  | 'progress_update' // parent ← progress report added
  | 'note_added' // parent ← specialist note (existing)
  | 'new_message' // any party ← received a new chat message
  | 'child_assigned' // specialist ← admin assigned child (existing)
  | 'specialist_joined' // admin ← specialist accepted invite
  | 'new_child_added' // admin ← child added to org
  | 'child_absent' // parent ← child marked absent today
  | 'subscription_update' // admin ← billing / trial status
  | 'invoice_due' // parent ← invoice is now due / payment link ready
  | 'invoice_overdue' // parent ← invoice is overdue
  | 'payment_received' // parent ← the center recorded a payment for their child
  // ── Booking & Cohort ──────────────────────────────────────────────────────
  | 'booking_requested' // parent ← request sent, waiting for the centre
  | 'booking_new' // staff ← a parent booked and needs an answer
  | 'booking_confirmed' // parent ← booking confirmed (push + email)
  | 'booking_cancelled' // parent ← booking cancelled by specialist/admin
  | 'booking_reminder_24h' // parent ← reminder 24h before session
  | 'booking_reminder_1h' // parent ← reminder 1h before session
  | 'cohort_enrollment_confirmed' // parent ← enrolled in cohort group
  | 'cohort_session_reminder' // parent ← next cohort session reminder
  | 'cohort_new_session' // cohort participants ← new session added
  | 'report_ready' // parent ← specialist submitted progress report
  | 'payment_succeeded' // org admin ← subscription payment successful
  | 'payment_failed' // org admin ← payment failed, action needed
  | 'consultation_reminder_24h' // parent ← 1:1 consultation tomorrow
  | 'consultation_reminder_1h' // parent ← 1:1 consultation in 1 hour
  // ── Organization ownership claims ─────────────────────────────────────────
  | 'org_claim_approved' // claimant ← admin approved the claim, access granted
  | 'org_claim_rejected' // claimant ← admin could not confirm the claim
  // ── Organization news for parents ─────────────────────────────────────────
  | 'org_post_published' // parent ← organization published news they may see
  | 'post_reply' // private reply on a news post (family ↔ staff)
  // ── Parent join link ──────────────────────────────────────────────────────
  | 'join_request' // staff ← a parent asked to join through the group link and needs a decision
  | 'join_decided' // parent ← the organization confirmed or declined the request

export type NotificationCategory =
  | 'assignments'
  | 'messages'
  | 'reminders'
  | 'progressUpdates'
  | 'organizationUpdates'
  | 'billingUpdates'

export type NotificationRole = 'parent' | 'specialist' | 'admin'
export type NotificationChannel = 'in_app' | 'push' | 'both'
export type NotificationPriority = 'low' | 'normal' | 'high'
export type DeliveryStatus = 'pending' | 'sent' | 'failed' | 'skipped'

export interface NotificationMetadata {
  childId?: string
  taskId?: string
  specialistId?: string
  parentId?: string
  orgId?: string
  conversationId?: string
  /** news for parents: which post the notification is about */
  postId?: string
  deepLink?: string
}

export interface CreateNotificationPayload {
  userId: string
  orgId?: string
  role: NotificationRole
  type: NotificationType
  category: NotificationCategory
  title: string
  body: string
  metadata?: NotificationMetadata
  /** defaults to 'both' */
  channel?: NotificationChannel
  /** defaults to 'normal' */
  priority?: NotificationPriority
  /**
   * If set, skip creating the notification if the same dedupKey was used
   * within the last 24 hours for this userId.
   */
  dedupKey?: string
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

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  allEnabled: true,
  pushEnabled: true,
  inAppEnabled: true,
  categories: {
    assignments: true,
    messages: true,
    reminders: true,
    progressUpdates: true,
    organizationUpdates: true,
    billingUpdates: true,
  },
}

/** Maps each notification type to its category. */
export const TYPE_TO_CATEGORY: Record<NotificationType, NotificationCategory> = {
  task_assigned: 'assignments',
  task_reviewed: 'assignments',
  task_completed: 'assignments',
  homework_submitted: 'assignments',
  assignment_reminder: 'reminders',
  progress_update: 'progressUpdates',
  note_added: 'progressUpdates',
  new_message: 'messages',
  child_assigned: 'organizationUpdates',
  specialist_joined: 'organizationUpdates',
  new_child_added: 'organizationUpdates',
  child_absent: 'organizationUpdates',
  subscription_update: 'billingUpdates',
  invoice_due: 'billingUpdates',
  invoice_overdue: 'billingUpdates',
  payment_received: 'billingUpdates',
  // Booking & Cohort
  booking_requested: 'reminders',
  booking_new: 'organizationUpdates',
  booking_confirmed: 'reminders',
  booking_cancelled: 'reminders',
  booking_reminder_24h: 'reminders',
  booking_reminder_1h: 'reminders',
  cohort_enrollment_confirmed: 'reminders',
  cohort_session_reminder: 'reminders',
  cohort_new_session: 'reminders',
  report_ready: 'progressUpdates',
  payment_succeeded: 'billingUpdates',
  payment_failed: 'billingUpdates',
  consultation_reminder_24h: 'reminders',
  consultation_reminder_1h: 'reminders',
  org_claim_approved: 'organizationUpdates',
  org_claim_rejected: 'organizationUpdates',
  org_post_published: 'organizationUpdates',
  post_reply: 'messages',
  join_request: 'organizationUpdates',
  join_decided: 'organizationUpdates',
}
