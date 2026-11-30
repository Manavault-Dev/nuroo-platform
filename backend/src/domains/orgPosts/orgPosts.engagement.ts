import type { Firestore } from 'firebase-admin/firestore'

import {
  cleanCounts,
  postsPath,
  type ReactionCounts,
  type ReactionType,
} from './orgPosts.service.js'

export {
  REACTION_TYPES,
  cleanCounts,
  type ReactionCounts,
  type ReactionType,
} from './orgPosts.service.js'

/**
 * How families respond to a post: a reaction (one per parent) and "seen".
 *
 *   organizations/{org}/posts/{post}/reactions/{parentUid}  { type, at }
 *   organizations/{org}/posts/{post}/views/{parentUid}      { at }
 *
 * The post document keeps running totals (reactionCounts, viewCount) so a feed
 * page never has to read these subcollections. The totals and the per-parent
 * record change together in one transaction, so they cannot drift apart.
 */

const reactionPath = (orgId: string, postId: string, uid: string) =>
  `${postsPath(orgId)}/${postId}/reactions/${uid}`
const viewPath = (orgId: string, postId: string, uid: string) =>
  `${postsPath(orgId)}/${postId}/views/${uid}`

/**
 * Set, change or (type = null) remove this parent's reaction.
 * Returns the new totals and the parent's current reaction.
 */
export async function setReaction(
  db: Firestore,
  orgId: string,
  postId: string,
  uid: string,
  type: ReactionType | null
): Promise<{ counts: ReactionCounts; mine: ReactionType | null }> {
  const postRef = db.doc(`${postsPath(orgId)}/${postId}`)
  const myRef = db.doc(reactionPath(orgId, postId, uid))

  return db.runTransaction(async (tx) => {
    const [postSnap, mySnap] = await Promise.all([tx.get(postRef), tx.get(myRef)])
    const counts = cleanCounts(postSnap.data()?.reactionCounts)
    const previous = (mySnap.data()?.type as ReactionType | undefined) ?? null

    if (previous === type) return { counts, mine: previous }

    if (previous) counts[previous] = Math.max(0, (counts[previous] ?? 1) - 1)
    if (type) counts[type] = (counts[type] ?? 0) + 1

    const cleaned = cleanCounts(counts)
    tx.update(postRef, { reactionCounts: cleaned })
    if (type) tx.set(myRef, { type, at: new Date() })
    else tx.delete(myRef)
    return { counts: cleaned, mine: type }
  })
}

/** The reaction each parent in `postIds` has given (null when none). */
export async function myReactions(
  db: Firestore,
  orgId: string,
  uid: string,
  postIds: string[]
): Promise<Map<string, ReactionType | null>> {
  const snaps = await Promise.all(postIds.map((id) => db.doc(reactionPath(orgId, id, uid)).get()))
  return new Map(
    postIds.map((id, i) => [id, (snaps[i].data()?.type as ReactionType | undefined) ?? null])
  )
}

/** Remember that this parent has seen the post — once, however often it is reported. */
export async function markSeen(
  db: Firestore,
  orgId: string,
  postId: string,
  uid: string
): Promise<boolean> {
  const postRef = db.doc(`${postsPath(orgId)}/${postId}`)
  const viewRef = db.doc(viewPath(orgId, postId, uid))

  return db.runTransaction(async (tx) => {
    const [postSnap, viewSnap] = await Promise.all([tx.get(postRef), tx.get(viewRef)])
    if (viewSnap.exists) return false
    const seen = Number(postSnap.data()?.viewCount ?? 0)
    tx.set(viewRef, { at: new Date() })
    tx.update(postRef, { viewCount: seen + 1 })
    return true
  })
}

// ── Names for the staff-only "who responded" view ─────────────────────────────

export async function parentDisplayNames(
  db: Firestore,
  orgId: string,
  uids: string[]
): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  await Promise.all(
    uids.map(async (uid) => {
      const [orgParent, user] = await Promise.all([
        db.doc(`orgParents/${orgId}/parents/${uid}`).get(),
        db.doc(`users/${uid}`).get(),
      ])
      const o = orgParent.data()
      const u = user.data()
      const name =
        (o?.fullName as string | undefined) ||
        (o?.name as string | undefined) ||
        (u?.fullName as string | undefined) ||
        (u?.displayName as string | undefined) ||
        ''
      names.set(uid, name.trim() || '—')
    })
  )
  return names
}
