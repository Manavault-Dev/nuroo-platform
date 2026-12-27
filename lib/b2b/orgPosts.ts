/**
 * News for parents — shared types and pure rules for the composer.
 *
 * Pure functions (no React, no network) so the rules that matter — who may
 * address whom, what is required — are unit-tested.
 */

export type OrgPostType = 'announcement' | 'activity_update' | 'child_update'
export type OrgPostAudienceType = 'organization' | 'group' | 'child'

/** A photo or video of a post. Never a URL: files are fetched with the user's login. */
interface OrgPostPhoto {
  id: string
  width: number
  height: number
  /** missing on posts published before videos existed: those are photos */
  kind?: 'image' | 'video'
  /** videos only, in seconds */
  duration?: number | null
  /** videos only: false when the poster frame could not be made */
  hasPoster?: boolean
}

export type ReactionKind = 'heart' | 'like' | 'clap'
export const REACTION_KINDS: ReactionKind[] = ['heart', 'like', 'clap']
export const REACTION_EMOJI: Record<ReactionKind, string> = { heart: '❤️', like: '👍', clap: '👏' }
export type ReactionCounts = Partial<Record<ReactionKind, number>>

export function reactionTotal(counts: ReactionCounts | undefined): number {
  return REACTION_KINDS.reduce((sum, kind) => sum + (counts?.[kind] ?? 0), 0)
}

/** Who has seen a post and who responded — for the organization's staff only. */
export interface PostEngagement {
  recipients: number
  seen: Array<{ uid: string; name: string; at: string | null }>
  notSeen: Array<{ uid: string; name: string }>
  reactions: Array<{ uid: string; name: string; type: ReactionKind; at: string | null }>
  counts: ReactionCounts
}

/** Private conversations with families about a post — organization staff only. */
export interface ReplyThread {
  parentUid: string
  name: string
  count: number
  unread: number
  lastAt: string
  lastFrom: 'parent' | 'staff'
}

export interface ReplyMessage {
  id: string
  from: 'parent' | 'staff'
  authorName: string
  body: string
  createdAt: string
}

export const MAX_REPLY_LENGTH = 1000

export interface OrgPost {
  id: string
  type: OrgPostType
  audienceType: OrgPostAudienceType
  /** who exactly it was addressed to (staff only) */
  audience?: {
    type: OrgPostAudienceType
    groupId?: string
    groupOwnerId?: string
    childId?: string
  }
  title: string | null
  body: string
  media: OrgPostPhoto[]
  /** how many families reacted, by kind */
  reactions?: ReactionCounts
  /** families that opened it, out of those it was sent to */
  engagement?: { seen: number; recipients: number | null }
  /** families who wrote privately, and how many of those have unread messages */
  replies?: { threads: number; unread: number }
  authorName: string
  authorRole: 'org_admin' | 'specialist'
  /** who wrote it (staff only) — only they and admins may change it or read the replies */
  authorId?: string
  createdAt: string
  updatedAt: string
  /** heads the feed and never ages into the archive */
  pinned?: boolean
  /** in the archive: put there by hand, or older than 90 days and not pinned */
  archived?: boolean
}

export interface OrgPostPage {
  items: OrgPost[]
  nextCursor: string | null
}

/** The numbers over the feed: what the centre has published (`GET /orgs/:orgId/posts/stats`). */
export interface OrgPostStats {
  feed: { total: number; thisMonth: number; byType: Record<OrgPostType, number> }
  archive: { total: number }
}

/** The first moment of the viewer's own current month, as the server wants it. */
export function monthStartIso(now: Date = new Date()): string {
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
}

/** The number to show on a filter chip: how many posts of that kind the feed holds. */
export function chipCount(stats: OrgPostStats | null, filter: PostTypeFilter): number | null {
  if (!stats) return null
  return filter === 'all' ? stats.feed.total : stats.feed.byType[filter]
}

export interface CreateOrgPostInput {
  type: OrgPostType
  title?: string
  body: string
  mediaIds?: string[]
  audience: {
    type: OrgPostAudienceType
    groupId?: string
    groupOwnerId?: string
    childId?: string
  }
}

export const TITLE_MAX = 200
export const BODY_MAX = 5000
export const MAX_PHOTOS = 10
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export const MAX_VIDEOS = 3
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024
export const MAX_VIDEO_SECONDS = 15 * 60
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime']

export type PhotoProblem = 'type' | 'size' | 'videoType' | 'videoSize'

export const isVideoFile = (file: { type: string }): boolean => file.type.startsWith('video/')

/** Short "1:05" / "12:30" label for a video's length. */
export function formatDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return ''
  const total = Math.round(seconds)
  const m = Math.floor(total / 60)
  const sec = total % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

/** Check a picked file before uploading it (the server checks again). */
export function photoProblem(file: { type: string; size: number }): PhotoProblem | null {
  if (isVideoFile(file)) {
    if (!VIDEO_TYPES.includes(file.type)) return 'videoType'
    if (file.size > MAX_VIDEO_BYTES) return 'videoSize'
    return null
  }
  if (!PHOTO_TYPES.includes(file.type)) return 'type'
  if (file.size > MAX_PHOTO_BYTES) return 'size'
  return null
}

export interface AudienceGroup {
  id: string
  name: string
  ownerId?: string
  parentCount?: number
}

export interface AudienceChild {
  id: string
  name: string
}

export interface PostDraft {
  audienceType: OrgPostAudienceType | null
  groupId: string
  childId: string
  /** only used for organization / group audiences */
  type: Exclude<OrgPostType, 'child_update'>
  title: string
  body: string
}

export const EMPTY_DRAFT: PostDraft = {
  audienceType: null,
  groupId: '',
  childId: '',
  type: 'announcement',
  title: '',
  body: '',
}

/**
 * Who may address whom. Mirrors the server (which enforces it): every staff member — admin or
 * specialist — may write to the whole organization, any group or one child (Dec 2026).
 */
export function allowedAudiences(): OrgPostAudienceType[] {
  return ['organization', 'group', 'child']
}

/** A news item about one child is always a child update — nothing else is. */
export function resolvePostType(draft: Pick<PostDraft, 'audienceType' | 'type'>): OrgPostType {
  return draft.audienceType === 'child' ? 'child_update' : draft.type
}

export type DraftErrorCode =
  | 'audienceRequired'
  | 'audienceNotAllowed'
  | 'groupRequired'
  | 'groupOwnerUnknown'
  | 'childRequired'
  | 'bodyRequired'
  | 'bodyTooLong'
  | 'titleTooLong'

export interface DraftContext {
  isAdmin: boolean
  groups: AudienceGroup[]
  children: AudienceChild[]
  /** photos already uploaded and attached to this draft */
  photoCount?: number
}

export function validateDraft(draft: PostDraft, ctx: DraftContext): DraftErrorCode[] {
  const errors: DraftErrorCode[] = []

  if (!draft.audienceType) {
    errors.push('audienceRequired')
  } else if (!allowedAudiences().includes(draft.audienceType)) {
    errors.push('audienceNotAllowed')
  } else if (draft.audienceType === 'group') {
    const group = ctx.groups.find((g) => g.id === draft.groupId)
    if (!group) errors.push('groupRequired')
    // An admin must name the group's owner; the list gives it for admins.
    else if (ctx.isAdmin && !group.ownerId) errors.push('groupOwnerUnknown')
  } else if (draft.audienceType === 'child') {
    if (!ctx.children.some((c) => c.id === draft.childId)) errors.push('childRequired')
  }

  const body = draft.body.trim()
  // Words or photos — a post of only pictures is fine.
  if (!body && !(ctx.photoCount && ctx.photoCount > 0)) errors.push('bodyRequired')
  else if (body.length > BODY_MAX) errors.push('bodyTooLong')
  if (draft.title.trim().length > TITLE_MAX) errors.push('titleTooLong')

  return errors
}

export function buildCreateInput(
  draft: PostDraft,
  ctx: DraftContext,
  mediaIds: string[] = []
): CreateOrgPostInput {
  const title = draft.title.trim()
  const input: CreateOrgPostInput = {
    type: resolvePostType(draft),
    body: draft.body.trim(),
    audience: { type: draft.audienceType as OrgPostAudienceType },
  }
  if (title) input.title = title
  if (mediaIds.length > 0) input.mediaIds = mediaIds

  if (draft.audienceType === 'group') {
    input.audience.groupId = draft.groupId
    // the group's owner, so a colleague's group can be named too
    input.audience.groupOwnerId = ctx.groups.find((g) => g.id === draft.groupId)?.ownerId
  } else if (draft.audienceType === 'child') {
    input.audience.childId = draft.childId
  }
  return input
}

// ── Browsing many posts ──────────────────────────────────────────────────────

export type PostTypeFilter = 'all' | OrgPostType

/**
 * The posts that match a type and a search text. The text is looked for in the title,
 * the body and the author's name, ignoring case and extra spaces. Order is kept.
 */
export function filterPosts(
  posts: OrgPost[],
  filter: { type: PostTypeFilter; query: string }
): OrgPost[] {
  const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean)
  return posts.filter((post) => {
    if (filter.type !== 'all' && post.type !== filter.type) return false
    if (words.length === 0) return true
    const haystack = `${post.title ?? ''} ${post.body} ${post.authorName}`.toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}

export interface PostCover {
  /** the picture to show (for a video: its poster) */
  media: OrgPostPhoto
  isVideo: boolean
  /** how many photos and videos the post has in all */
  count: number
}

/** What a gallery tile shows for a post: its first photo or video, or nothing for plain text. */
export function coverOf(post: Pick<OrgPost, 'media'>): PostCover | null {
  const first = post.media[0]
  if (!first) return null
  return { media: first, isVideo: first.kind === 'video', count: post.media.length }
}

/** A video that has no poster frame has no picture to show: its tile is a plain dark one. */
export const hasPicture = (cover: PostCover): boolean =>
  !(cover.isVideo && cover.media.hasPoster === false)
