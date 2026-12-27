'use client'

import type { Analytics as FirebaseAnalytics } from 'firebase/analytics'
import { getClientAnalytics } from '@/lib/firebase/config'

// Safe event logger — wraps Firebase Analytics
// Never include child names, diagnoses, therapy notes, or private content
function track(eventName: string, params?: Record<string, string | number | boolean>) {
  void getClientAnalytics()
    .then(async (instance) => {
      if (!instance) return

      try {
        const { logEvent: firebaseLogEvent } = await import('firebase/analytics')
        firebaseLogEvent(instance as FirebaseAnalytics, eventName, params as Record<string, string>)
      } catch {
        // Analytics must never break the app
      }
    })
    .catch(() => {
      // Analytics must never break the app
    })
}

// ─── Parent events ─────────────────────────────────────────────────────────
export const Analytics = {
  // Parent
  parentSignup: () => track('parent_signup'),
  parentLogin: () => track('parent_login'),
  childAdded: () => track('child_added'),
  assignmentOpened: (params?: { assignmentId?: string }) => track('assignment_opened', params),
  assignmentCompleted: (params?: { assignmentId?: string }) =>
    track('assignment_completed', params),
  activityFeedOpened: () => track('activity_feed_opened'),
  specialistNoteViewed: () => track('specialist_note_viewed'),
  notificationEnabled: () => track('notification_enabled'),

  // Specialist / org
  specialistLogin: () => track('specialist_login'),
  childViewed: () => track('child_viewed'),
  assignmentCreated: () => track('assignment_created'),
  assignmentCreatedWithAi: () => track('assignment_created_with_ai'),
  aiAssignmentGenerationFailed: (params?: { errorType?: string }) =>
    track('ai_assignment_generation_failed', params),
  specialistNoteCreated: () => track('specialist_note_created'),
  parentReplyReceived: () => track('parent_reply_received'),
  activityFeedItemCreated: () => track('activity_feed_item_created'),
  paymentRecorded: () => track('payment_recorded'),
  attendanceRecorded: () => track('attendance_recorded'),

  // News for parents — IDs and categories only, never names or post text
  orgPostPublished: (params: { postType: string; audienceType: string }) =>
    track('organization_post_published', {
      post_type: params.postType,
      audience_type: params.audienceType,
      source: 'organization_portal',
    }),
  orgPostDeleted: () => track('organization_post_deleted', { source: 'organization_portal' }),
  orgPostReplied: () => track('organization_post_replied', { source: 'organization_portal' }),

  // Parent-invitation funnel — the steps before a parent is connected. Surfaces and
  // sources only: never tokens, names or ids.
  parentInviteViewed: (params: { platform: string }) =>
    track('parent_invite_viewed', { platform: params.platform, source: 'web_invite_page' }),
  parentInviteOpenAppClicked: (params: { platform: string }) =>
    track('parent_invite_open_app_clicked', { platform: params.platform }),
  parentInviteStoreClicked: (params: { store: 'app_store' | 'google_play'; platform: string }) =>
    track('parent_invite_store_clicked', { store: params.store, platform: params.platform }),
  // Organization group link — the one link a specialist posts in the parents' chat.
  parentJoinLinkViewed: (params: { platform: string }) =>
    track('parent_join_link_viewed', { platform: params.platform, source: 'web_join_page' }),
  parentJoinLinkOpenAppClicked: (params: { platform: string }) =>
    track('parent_join_link_open_app_clicked', { platform: params.platform }),
  parentJoinLinkStoreClicked: (params: { store: 'app_store' | 'google_play'; platform: string }) =>
    track('parent_join_link_store_clicked', { store: params.store, platform: params.platform }),
  organizationJoinLinkShared: (params: { method: 'whatsapp' | 'copy' | 'qr' }) =>
    track('organization_join_link_shared', { method: params.method }),
  organizationJoinRequestDecided: (params: { decision: 'approved' | 'rejected' }) =>
    track('organization_join_request_decided', { decision: params.decision }),
  organizationChildAdded: (params: {
    source: 'add_child_modal' | 'invites_page' | 'file_import'
    count?: number
  }) =>
    track('organization_child_added', {
      source: params.source,
      ...(params.count !== undefined ? { count: params.count } : {}),
    }),
  organizationParentInviteCreated: (params: {
    source: 'add_child_modal' | 'invites_page' | 'file_import' | 'child_profile'
    count?: number
  }) =>
    track('organization_parent_invite_created', {
      source: params.source,
      ...(params.count !== undefined ? { count: params.count } : {}),
    }),

  // Org / SaaS
  orgCreated: () => track('org_created'),
  specialistInvited: () => track('specialist_invited'),
  trialStarted: () => track('trial_started'),
  planUpgraded: (params: { planId: string }) => track('plan_upgraded', params),
  billingPageOpened: () => track('billing_page_opened'),
  paymentStarted: (params: { planId: string }) => track('payment_started', params),
  paymentSuccess: (params: { planId: string; amount?: number }) => track('payment_success', params),
  paymentFailed: (params?: { errorCode?: string }) => track('payment_failed', params),

  // Landing pricing CTAs
  landingRegisterCta: () => track('landing_register_clicked'),
  landingWhatsAppCta: () => track('landing_whatsapp_clicked'),
  pricingRegisterCta: () => track('pricing_register_clicked'),
  pricingContactCta: () => track('pricing_contact_clicked'),
}
