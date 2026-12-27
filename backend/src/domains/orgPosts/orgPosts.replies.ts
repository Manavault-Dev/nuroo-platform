import type { Firestore } from 'firebase-admin/firestore'

import { postsPath } from './orgPosts.service.js'

/**
 * Private replies: one conversation per family per post.
 *
 *   organizations/{org}/posts/{post}/threads/{parentUid}
 *       { messageCount, lastAt, unreadForStaff, unreadForParent }
 *   organizations/{org}/posts/{post}/threads/{parentUid}/messages/{id}
 *       { from: 'parent' | 'staff', authorId, authorName, body, createdAt }
 *
 * Only that family, the organization's admins and the post's author can see a
 * conversation. The post keeps a summary (replyThreads, unreadReplies) so a staff
 * list never has to read the conversations themselves. Message and counters are
 * written in one transaction so they cannot disagree.
 */

export const MAX_REPLY_LENGTH = 1000

export type ReplyFrom = 'parent' | 'staff'

export interface ReplyMessage {
  id: string
  from: ReplyFrom
  authorName: string
  body: string
  createdAt: string
}

const threadPath = (orgId: string, postId: string, parentUid: string) =>
  `${postsPath(orgId)}/${postId}/threads/${parentUid}`

const toIso = (v: unknown): string => {
  const d =
    v instanceof Date
      ? v
      : typeof (v as { toDate?: () => Date })?.toDate === 'function'
        ? (v as { toDate: () => Date }).toDate()
        : new Date(0)
  return d.toISOString()
}

export async function addReply(
  db: Firestore,
  input: {
    orgId: string
    postId: string
    parentUid: string
    from: ReplyFrom
    authorId: string
    authorName: string
    body: string
  }
): Promise<ReplyMessage | null> {
  const { orgId, postId, parentUid, from } = input
  const postRef = db.doc(`${postsPath(orgId)}/${postId}`)
  const threadRef = db.doc(threadPath(orgId, postId, parentUid))
  const messageRef = db.collection(`${threadPath(orgId, postId, parentUid)}/messages`).doc()
  const now = new Date()

  return db.runTransaction(async (tx) => {
    const [postSnap, threadSnap] = await Promise.all([tx.get(postRef), tx.get(threadRef)])
    const thread = threadSnap.data()

    // Staff can only answer a conversation the family started.
    if (from === 'staff' && !threadSnap.exists) return null

    const message = {
      from,
      authorId: input.authorId,
      authorName: input.authorName,
      body: input.body,
      createdAt: now,
    }
    tx.set(messageRef, message)

    tx.set(threadRef, {
      parentUid,
      messageCount: Number(thread?.messageCount ?? 0) + 1,
      lastAt: now,
      lastFrom: from,
      unreadForStaff: Number(thread?.unreadForStaff ?? 0) + (from === 'parent' ? 1 : 0),
      unreadForParent: Number(thread?.unreadForParent ?? 0) + (from === 'staff' ? 1 : 0),
    })

    // Summary on the post, for the staff list.
    const post = postSnap.data()
    tx.update(postRef, {
      replyThreads: Number(post?.replyThreads ?? 0) + (threadSnap.exists ? 0 : 1),
      unreadReplies: Number(post?.unreadReplies ?? 0) + (from === 'parent' ? 1 : 0),
    })

    return {
      id: messageRef.id,
      from,
      authorName: input.authorName,
      body: input.body,
      createdAt: now.toISOString(),
    }
  })
}

/** The reader has opened the conversation: nothing is unread for them any more. */
export async function markThreadRead(
  db: Firestore,
  orgId: string,
  postId: string,
  parentUid: string,
  reader: ReplyFrom
): Promise<void> {
  const postRef = db.doc(`${postsPath(orgId)}/${postId}`)
  const threadRef = db.doc(threadPath(orgId, postId, parentUid))

  await db.runTransaction(async (tx) => {
    const [postSnap, threadSnap] = await Promise.all([tx.get(postRef), tx.get(threadRef)])
    if (!threadSnap.exists) return
    const thread = threadSnap.data()!

    if (reader === 'parent') {
      if (Number(thread.unreadForParent ?? 0) === 0) return
      tx.update(threadRef, { unreadForParent: 0 })
      return
    }

    const unread = Number(thread.unreadForStaff ?? 0)
    if (unread === 0) return
    tx.update(threadRef, { unreadForStaff: 0 })
    tx.update(postRef, {
      unreadReplies: Math.max(0, Number(postSnap.data()?.unreadReplies ?? 0) - unread),
    })
  })
}

export async function listReplies(
  db: Firestore,
  orgId: string,
  postId: string,
  parentUid: string
): Promise<ReplyMessage[]> {
  const snap = await db
    .collection(`${threadPath(orgId, postId, parentUid)}/messages`)
    .orderBy('createdAt', 'asc')
    .get()
  return snap.docs.map((d) => {
    const m = d.data()
    return {
      id: d.id,
      from: m.from as ReplyFrom,
      authorName: m.authorName as string,
      body: m.body as string,
      createdAt: toIso(m.createdAt),
    }
  })
}

/** For a parent's feed page: how many messages and how many unread, per post. */
export async function myThreads(
  db: Firestore,
  orgId: string,
  uid: string,
  postIds: string[]
): Promise<Map<string, { count: number; unread: number }>> {
  const snaps = await Promise.all(postIds.map((id) => db.doc(threadPath(orgId, id, uid)).get()))
  return new Map(
    postIds.map((id, i) => {
      const t = snaps[i].data()
      return [id, { count: Number(t?.messageCount ?? 0), unread: Number(t?.unreadForParent ?? 0) }]
    })
  )
}

export interface ThreadSummary {
  parentUid: string
  count: number
  unread: number
  lastAt: string
  lastFrom: ReplyFrom
}

export async function listThreads(
  db: Firestore,
  orgId: string,
  postId: string
): Promise<ThreadSummary[]> {
  const snap = await db.collection(`${postsPath(orgId)}/${postId}/threads`).get()
  return snap.docs
    .map((d) => {
      const t = d.data()
      return {
        parentUid: d.id,
        count: Number(t.messageCount ?? 0),
        unread: Number(t.unreadForStaff ?? 0),
        lastAt: toIso(t.lastAt),
        lastFrom: (t.lastFrom as ReplyFrom) ?? 'parent',
      }
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt))
}

/** The organization's admins. With a branch given, an admin of another branch is left out. */
export async function adminIds(
  db: Firestore,
  orgId: string,
  branchId?: string | null
): Promise<string[]> {
  const members = await db.collection(`organizations/${orgId}/members`).get()
  return members.docs
    .filter((m) => {
      const d = m.data()
      const isAdmin = ['org_admin', 'admin', 'independent_specialist'].includes(d.role)
      const otherBranch = branchId !== undefined && d.branchId && d.branchId !== branchId
      return d.status === 'active' && isAdmin && !otherBranch
    })
    .map((m) => m.id)
}

/** Who to tell about something a family did: the person it concerns and the admins. */
export async function staffToNotify(
  db: Firestore,
  orgId: string,
  authorId: string,
  branchId?: string | null
): Promise<string[]> {
  return [...new Set([authorId, ...(await adminIds(db, orgId, branchId))])]
}
