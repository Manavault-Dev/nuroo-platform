import type { Firestore } from 'firebase-admin/firestore'

import { childIdsOfGroup } from '../groups/groupRoster.js'

/**
 * News for parents ("org posts").
 *
 * One collection — organizations/{orgId}/posts — with an explicit audience:
 *   - organization : every family connected to the organization
 *   - group        : families whose child is in one group (specialists/{owner}/groups/{id})
 *   - child        : the family of one child
 *
 * Visibility is decided here, on the backend, for every read. The client never
 * filters. Parent-facing reads never reveal who else got the post.
 */

export const POST_TYPES = ['announcement', 'activity_update', 'child_update'] as const
export type PostType = (typeof POST_TYPES)[number]

export type PostAudience =
  | { type: 'organization' }
  | { type: 'group'; groupId: string; groupOwnerId: string }
  | { type: 'child'; childId: string }

export interface PostDoc {
  type: PostType
  audience: PostAudience
  title: string | null
  body: string
  authorId: string
  authorName: string
  authorRole: 'org_admin' | 'specialist'
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
  /** shown above the rest and never ages into the archive */
  pinned?: boolean
  pinnedAt?: Date | null
  /** put into the archive by hand (older posts go there by themselves) */
  archivedAt?: Date | null
  archivedBy?: string | null
}

// ── Archive ───────────────────────────────────────────────────────────────────

/** A post leaves the feed for the archive this long after it was published, unless pinned. */
export const ARCHIVE_AFTER_DAYS = 90
/** How many posts an organization can keep pinned at once. */
export const MAX_PINNED = 5

const DAY_MS = 24 * 60 * 60 * 1000

/** Posts published before this moment have aged into the archive. */
export function archiveCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - ARCHIVE_AFTER_DAYS * DAY_MS)
}

export function isPinned(data: FirebaseFirestore.DocumentData): boolean {
  return data.pinned === true
}

/** In the archive: put there by hand, or old and not pinned. Deleted posts are neither. */
export function isArchived(data: FirebaseFirestore.DocumentData, now: Date = new Date()): boolean {
  if (data.archivedAt) return true
  if (isPinned(data)) return false
  return toDate(data.createdAt).getTime() < archiveCutoff(now).getTime()
}

/** A photo or video of a post: an id, its size and kind — never a URL. */
export interface PostMediaRef {
  id: string
  width: number
  height: number
  /** missing on posts published before videos existed: those are photos */
  kind?: 'image' | 'video'
  /** videos only */
  duration?: number | null
  bytes?: number
  mime?: string
  /** videos only: false when the poster frame could not be made */
  hasPoster?: boolean
}

export interface PostView {
  id: string
  type: PostType
  audienceType: PostAudience['type']
  title: string | null
  body: string
  media: PostMediaRef[]
  /** how many families reacted, by kind (no names) */
  reactions: ReactionCounts
  authorName: string
  authorRole: PostDoc['authorRole']
  createdAt: string
  updatedAt: string
  pinned: boolean
  archived: boolean
}

export const REACTION_TYPES = ['heart', 'like', 'clap'] as const
export type ReactionType = (typeof REACTION_TYPES)[number]

export type ReactionCounts = Partial<Record<ReactionType, number>>

/** Never negative, never unknown types — whatever the document holds. */
export function cleanCounts(raw: unknown): ReactionCounts {
  const out: ReactionCounts = {}
  if (!raw || typeof raw !== 'object') return out
  for (const type of REACTION_TYPES) {
    const n = (raw as Record<string, unknown>)[type]
    if (typeof n === 'number' && n > 0) out[type] = Math.floor(n)
  }
  return out
}

export const postsPath = (orgId: string) => `organizations/${orgId}/posts`

export function toDate(value: unknown): Date {
  if (value instanceof Date) return value
  const maybe = value as { toDate?: () => Date } | null | undefined
  if (maybe && typeof maybe.toDate === 'function') return maybe.toDate()
  return new Date(0)
}

/**
 * The app picks a card's colour and icon by the type, and installed versions crash the whole feed
 * on one they do not know. A bad record must never reach them: show it as an announcement.
 */
export function knownPostType(value: unknown): PostType {
  return POST_TYPES.includes(value as PostType) ? (value as PostType) : 'announcement'
}

export function toPostView(id: string, data: FirebaseFirestore.DocumentData): PostView {
  return {
    id,
    type: knownPostType(data.type),
    audienceType: data.audience?.type,
    title: data.title ?? null,
    body: data.body,
    media: (data.media as PostMediaRef[] | undefined) ?? [],
    reactions: cleanCounts(data.reactionCounts),
    authorName: data.authorName,
    authorRole: data.authorRole,
    createdAt: toDate(data.createdAt).toISOString(),
    updatedAt: toDate(data.updatedAt).toISOString(),
    pinned: isPinned(data),
    archived: isArchived(data),
  }
}

/** What staff see: the same, plus who it was addressed to and how many have seen it. */
export type StaffPostView = PostView & {
  authorId: string
  audience: PostAudience
  /** families that opened it, out of those it was sent to (at publishing time) */
  engagement: { seen: number; recipients: number | null }
  /** private replies from families: how many conversations, how many have unread messages */
  replies: { threads: number; unread: number }
}

export function toStaffPostView(id: string, data: FirebaseFirestore.DocumentData): StaffPostView {
  return {
    ...toPostView(id, data),
    // staff only: lets the page offer edit/pin/archive/delete just to the author (and admins)
    authorId: typeof data.authorId === 'string' ? data.authorId : '',
    audience: data.audience,
    engagement: {
      seen: Number(data.viewCount ?? 0),
      recipients: typeof data.recipientCount === 'number' ? data.recipientCount : null,
    },
    replies: {
      threads: Number(data.replyThreads ?? 0),
      unread: Number(data.unreadReplies ?? 0),
    },
  }
}

// ── Who is a parent here ──────────────────────────────────────────────────────

/** Children of this organization the parent is currently connected to. */
export async function getParentChildIds(
  db: Firestore,
  orgId: string,
  parentUid: string
): Promise<string[]> {
  const snap = await db
    .collection(`organizations/${orgId}/children`)
    .where('parentUserId', '==', parentUid)
    .get()
  // A child whose connection was revoked (assigned !== true) gives no access.
  return snap.docs.filter((d) => d.data().assigned === true).map((d) => d.id)
}

// A picture of a feed is a separate request each, and every one of them re-checks
// access. Remembering the answer for a few seconds spares the database ~4 reads per
// picture; a disconnected parent loses access within this time.
const CHILD_IDS_TTL_MS = 20_000
const childIdsCache = new Map<string, { at: number; ids: Promise<string[]> }>()

export async function getParentChildIdsCached(
  db: Firestore,
  orgId: string,
  parentUid: string
): Promise<string[]> {
  const key = `${orgId}/${parentUid}`
  const hit = childIdsCache.get(key)
  if (hit && Date.now() - hit.at < CHILD_IDS_TTL_MS) return hit.ids
  const ids = getParentChildIds(db, orgId, parentUid)
  childIdsCache.set(key, { at: Date.now(), ids })
  // A failed lookup must not be remembered.
  ids.catch(() => childIdsCache.delete(key))
  if (childIdsCache.size > 5000) {
    const oldest = childIdsCache.keys().next().value
    if (oldest) childIdsCache.delete(oldest)
  }
  return ids
}

export function clearParentChildIdsCache(): void {
  childIdsCache.clear()
}

export interface ParentContext {
  uid: string
  childIds: Set<string>
  /** this parent's children in a group, looked up once per feed request */
  groupMember: Map<string, Promise<string[]>>
}

export function makeParentContext(uid: string, childIds: string[]): ParentContext {
  return { uid, childIds: new Set(childIds), groupMember: new Map() }
}

/**
 * Which of this parent's children a post is about — so a family with two children in
 * one centre reads one feed, each post marked with its child. All of them for news to
 * the whole centre; none when the post is not for this family (or is deleted).
 */
export async function childrenConcerned(
  db: Firestore,
  orgId: string,
  data: FirebaseFirestore.DocumentData,
  ctx: ParentContext
): Promise<string[]> {
  if (data.deletedAt) return []
  if (ctx.childIds.size === 0) return [] // not connected (or revoked)

  const audience = data.audience as PostAudience | undefined
  switch (audience?.type) {
    case 'organization':
      return [...ctx.childIds]
    case 'child':
      return ctx.childIds.has(audience.childId) ? [audience.childId] : []
    case 'group': {
      const key = `${audience.groupOwnerId}/${audience.groupId}`
      let lookup = ctx.groupMember.get(key)
      if (!lookup) {
        lookup = (async () => {
          const groupSnap = await db
            .doc(`specialists/${audience.groupOwnerId}/groups/${audience.groupId}`)
            .get()
          // The group must belong to THIS organization.
          if (!groupSnap.exists || groupSnap.data()?.orgId !== orgId) return []
          // A family is in a group through its child.
          const members = await childIdsOfGroup(
            db,
            audience.groupOwnerId,
            audience.groupId,
            groupSnap.data()
          )
          return [...new Set(members.filter((id) => ctx.childIds.has(id)))]
        })()
        ctx.groupMember.set(key, lookup)
      }
      return lookup
    }
    default:
      return []
  }
}

/** Can this parent see this post? Deleted posts are never visible. */
export async function canParentSee(
  db: Firestore,
  orgId: string,
  data: FirebaseFirestore.DocumentData,
  ctx: ParentContext
): Promise<boolean> {
  return (await childrenConcerned(db, orgId, data, ctx)).length > 0
}

// ── Cursor ────────────────────────────────────────────────────────────────────

export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ t: createdAt.getTime(), id })).toString('base64url')
}

export function decodeCursor(cursor: string | undefined): { t: number; id: string } | null {
  if (!cursor) return null
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
    if (typeof parsed?.t === 'number' && typeof parsed?.id === 'string') return parsed
  } catch {
    /* fall through */
  }
  return null
}

/**
 * Newest-first page of posts for which `visible` says yes. Reads the posts
 * collection in batches until the page is full (visibility is decided per
 * post, so a batch can contain few visible ones).
 */
export async function pagePosts<T = PostView>(
  db: Firestore,
  orgId: string,
  opts: {
    limit: number
    cursor?: string
    visible: (data: FirebaseFirestore.DocumentData) => Promise<boolean>
    /** how to present an item; parents get the default (no audience details) */
    view?: (id: string, data: FirebaseFirestore.DocumentData) => T
    /** posts published before this are not looked at (the feed stops where the archive begins) */
    since?: Date
    /** without a cursor, start with the posts published before this (the archive begins there) */
    before?: Date
  }
): Promise<{ items: T[]; nextCursor: string | null }> {
  const BATCH = 30
  const MAX_BATCHES = 6
  const items: T[] = []
  const present = opts.view ?? ((id, data) => toPostView(id, data) as unknown as T)
  const times: Array<{ createdAt: Date; id: string }> = []
  let last = decodeCursor(opts.cursor)
  let exhausted = false
  let lastScanned: { createdAt: Date; id: string } | null = null

  for (let i = 0; i < MAX_BATCHES && items.length <= opts.limit && !exhausted; i++) {
    let query = db.collection(postsPath(orgId)).orderBy('createdAt', 'desc')
    if (last) query = query.startAfter(new Date(last.t))
    else if (opts.before) query = query.startAfter(opts.before)
    const snap = await query.limit(BATCH).get()
    if (snap.docs.length < BATCH) exhausted = true

    for (const doc of snap.docs) {
      const data = doc.data()
      if (opts.since && toDate(data.createdAt).getTime() < opts.since.getTime()) {
        exhausted = true
        break
      }
      lastScanned = { createdAt: toDate(data.createdAt), id: doc.id }
      if (await opts.visible(data)) {
        items.push(present(doc.id, data))
        times.push({ createdAt: toDate(data.createdAt), id: doc.id })
        if (items.length > opts.limit) break
      }
    }
    if (lastScanned) last = { t: lastScanned.createdAt.getTime(), id: lastScanned.id }
  }

  const overflow = items.length > opts.limit
  const page = items.slice(0, opts.limit)
  let nextCursor: string | null = null
  if (overflow && page.length > 0) {
    // Resume right after the last item of this page.
    const tail = times[page.length - 1]
    nextCursor = encodeCursor(tail.createdAt, tail.id)
  } else if (!exhausted && lastScanned) {
    // Scan budget ran out before the page filled: resume where scanning stopped.
    nextCursor = encodeCursor(lastScanned.createdAt, lastScanned.id)
  }
  return { items: page, nextCursor }
}

/**
 * The pinned posts `visible` lets through, the most recently pinned first. They head the
 * first page of the feed; the pages themselves skip them.
 */
export async function pinnedPosts<T = PostView>(
  db: Firestore,
  orgId: string,
  opts: {
    visible: (data: FirebaseFirestore.DocumentData) => Promise<boolean>
    view?: (id: string, data: FirebaseFirestore.DocumentData) => T
  }
): Promise<T[]> {
  const present = opts.view ?? ((id, data) => toPostView(id, data) as unknown as T)
  const snap = await db.collection(postsPath(orgId)).where('pinned', '==', true).get()
  const docs = snap.docs
    .map((d) => ({ id: d.id, data: d.data() }))
    .filter((d) => !d.data.deletedAt && !d.data.archivedAt)
    .sort(
      (a, b) =>
        toDate(b.data.pinnedAt ?? b.data.createdAt).getTime() -
        toDate(a.data.pinnedAt ?? a.data.createdAt).getTime()
    )
  const out: T[] = []
  for (const d of docs) if (await opts.visible(d.data)) out.push(present(d.id, d.data))
  return out
}

/**
 * Posts put away by hand before they were old enough to age out, newest first. They are newer
 * than every aged post, so they head the archive. Archived after the cutoff means published
 * after it too, so one range on `archivedAt` finds them all (no extra index).
 */
async function archivedEarly<T>(
  db: Firestore,
  orgId: string,
  cutoff: Date,
  visible: (data: FirebaseFirestore.DocumentData) => Promise<boolean>,
  present: (id: string, data: FirebaseFirestore.DocumentData) => T
): Promise<T[]> {
  const snap = await db.collection(postsPath(orgId)).where('archivedAt', '>=', cutoff).get()
  const docs = snap.docs
    .map((d) => ({ id: d.id, data: d.data() }))
    .filter((d) => toDate(d.data.createdAt).getTime() >= cutoff.getTime())
    .sort((a, b) => toDate(b.data.createdAt).getTime() - toDate(a.data.createdAt).getTime())
  const out: T[] = []
  for (const d of docs) if (await visible(d.data)) out.push(present(d.id, d.data))
  return out
}

export type FeedSection = 'feed' | 'archive'

/**
 * One page of the feed or of the archive.
 *   feed    : pinned posts first (on the first page), then the posts younger than the cutoff
 *   archive : posts put away by hand early (on the first page), then the posts older than
 *             the cutoff that nobody pinned. Reading starts at the cutoff: however much was
 *             published lately, the first page of the archive is never an empty one.
 */
export async function pageSection<T = PostView>(
  db: Firestore,
  orgId: string,
  section: FeedSection,
  opts: {
    limit: number
    cursor?: string
    visible: (data: FirebaseFirestore.DocumentData) => Promise<boolean>
    view?: (id: string, data: FirebaseFirestore.DocumentData) => T
  }
): Promise<{ items: T[]; nextCursor: string | null }> {
  const now = new Date()
  if (section === 'archive') {
    const cutoff = archiveCutoff(now)
    const visible = async (data: FirebaseFirestore.DocumentData) =>
      !data.deletedAt && isArchived(data, now) && opts.visible(data)
    const present = opts.view ?? ((id, data) => toPostView(id, data) as unknown as T)
    const [early, page] = await Promise.all([
      opts.cursor ? Promise.resolve([] as T[]) : archivedEarly(db, orgId, cutoff, visible, present),
      pagePosts(db, orgId, { ...opts, before: cutoff, visible }),
    ])
    return { items: [...early, ...page.items], nextCursor: page.nextCursor }
  }
  const [pinned, page] = await Promise.all([
    opts.cursor ? Promise.resolve([] as T[]) : pinnedPosts(db, orgId, opts),
    pagePosts(db, orgId, {
      ...opts,
      since: archiveCutoff(now),
      visible: async (data) =>
        !data.deletedAt && !data.archivedAt && !isPinned(data) && opts.visible(data),
    }),
  ])
  return { items: [...pinned, ...page.items], nextCursor: page.nextCursor }
}

// ── Recipients (notifications) ────────────────────────────────────────────────

export async function resolveRecipients(
  db: Firestore,
  orgId: string,
  audience: PostAudience
): Promise<string[]> {
  if (audience.type === 'child') {
    const snap = await db.doc(`organizations/${orgId}/children/${audience.childId}`).get()
    const data = snap.data()
    return snap.exists && data?.assigned === true && typeof data.parentUserId === 'string'
      ? [data.parentUserId]
      : []
  }

  // Parents who are connected to the organization right now (revoked ones are not), by child.
  const childrenSnap = await db.collection(`organizations/${orgId}/children`).get()
  const parentOf = new Map<string, string>()
  for (const d of childrenSnap.docs) {
    const data = d.data()
    if (data.assigned === true && typeof data.parentUserId === 'string' && data.parentUserId) {
      parentOf.set(d.id, data.parentUserId)
    }
  }
  if (audience.type === 'organization') return [...new Set(parentOf.values())]

  // The parents of the group's children; a child with no parent yet has no one to tell.
  const members = await childIdsOfGroup(db, audience.groupOwnerId, audience.groupId)
  return [...new Set(members.map((id) => parentOf.get(id)).filter((uid): uid is string => !!uid))]
}
