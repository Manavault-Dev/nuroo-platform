import type { Firestore } from 'firebase-admin/firestore'

/**
 * News for parents ("org posts").
 *
 * One collection — organizations/{orgId}/posts — with an explicit audience:
 *   - organization : every family connected to the organization
 *   - group        : families of one group (specialists/{owner}/groups/{id})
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

function toDate(value: unknown): Date {
  if (value instanceof Date) return value
  const maybe = value as { toDate?: () => Date } | null | undefined
  if (maybe && typeof maybe.toDate === 'function') return maybe.toDate()
  return new Date(0)
}

export function toPostView(id: string, data: FirebaseFirestore.DocumentData): PostView {
  return {
    id,
    type: data.type,
    audienceType: data.audience?.type,
    title: data.title ?? null,
    body: data.body,
    media: (data.media as PostMediaRef[] | undefined) ?? [],
    reactions: cleanCounts(data.reactionCounts),
    authorName: data.authorName,
    authorRole: data.authorRole,
    createdAt: toDate(data.createdAt).toISOString(),
    updatedAt: toDate(data.updatedAt).toISOString(),
  }
}

/** What staff see: the same, plus who it was addressed to and how many have seen it. */
export type StaffPostView = PostView & {
  audience: PostAudience
  /** families that opened it, out of those it was sent to (at publishing time) */
  engagement: { seen: number; recipients: number | null }
  /** private replies from families: how many conversations, how many have unread messages */
  replies: { threads: number; unread: number }
}

export function toStaffPostView(id: string, data: FirebaseFirestore.DocumentData): StaffPostView {
  return {
    ...toPostView(id, data),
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
  /** group membership lookups, shared across one feed request */
  groupMember: Map<string, Promise<boolean>>
}

export function makeParentContext(uid: string, childIds: string[]): ParentContext {
  return { uid, childIds: new Set(childIds), groupMember: new Map() }
}

/** Can this parent see this post? Deleted posts are never visible. */
export async function canParentSee(
  db: Firestore,
  orgId: string,
  data: FirebaseFirestore.DocumentData,
  ctx: ParentContext
): Promise<boolean> {
  if (data.deletedAt) return false
  if (ctx.childIds.size === 0) return false // not connected (or revoked)

  const audience = data.audience as PostAudience | undefined
  switch (audience?.type) {
    case 'organization':
      return true
    case 'child':
      return ctx.childIds.has(audience.childId)
    case 'group': {
      const key = `${audience.groupOwnerId}/${audience.groupId}`
      let lookup = ctx.groupMember.get(key)
      if (!lookup) {
        lookup = (async () => {
          const [groupSnap, memberSnap] = await Promise.all([
            db.doc(`specialists/${audience.groupOwnerId}/groups/${audience.groupId}`).get(),
            db
              .doc(
                `specialists/${audience.groupOwnerId}/groups/${audience.groupId}/parents/${ctx.uid}`
              )
              .get(),
          ])
          // The group must belong to THIS organization.
          return groupSnap.exists && groupSnap.data()?.orgId === orgId && memberSnap.exists
        })()
        ctx.groupMember.set(key, lookup)
      }
      return lookup
    }
    default:
      return false
  }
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
    const snap = await query.limit(BATCH).get()
    if (snap.docs.length < BATCH) exhausted = true

    for (const doc of snap.docs) {
      const data = doc.data()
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

  // Parents who are connected to the organization right now (revoked ones are not).
  const childrenSnap = await db.collection(`organizations/${orgId}/children`).get()
  const connected = new Set<string>()
  for (const d of childrenSnap.docs) {
    const data = d.data()
    if (data.assigned === true && typeof data.parentUserId === 'string' && data.parentUserId) {
      connected.add(data.parentUserId)
    }
  }
  if (audience.type === 'organization') return [...connected]

  const groupParents = await db
    .collection(`specialists/${audience.groupOwnerId}/groups/${audience.groupId}/parents`)
    .get()
  return groupParents.docs.map((d) => d.id).filter((uid) => connected.has(uid))
}
