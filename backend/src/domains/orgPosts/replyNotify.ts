import type { FastifyBaseLogger } from 'fastify'
import type { Firestore } from 'firebase-admin/firestore'

import { dispatchToMany } from '../../modules/notifications/index.js'
import { staffToNotify, type ReplyFrom } from './orgPosts.replies.js'
import { postsPath } from './orgPosts.service.js'

/**
 * Tells the other side that a private reply arrived. The text itself never goes
 * into a notification — only that something is waiting.
 */
export async function notifyReply(
  log: FastifyBaseLogger,
  db: Firestore,
  input: {
    orgId: string
    postId: string
    parentUid: string
    from: ReplyFrom
    senderUid: string
    messageId: string
  }
): Promise<void> {
  const { orgId, postId, parentUid, from, senderUid, messageId } = input
  try {
    const [postSnap, orgSnap] = await Promise.all([
      db.doc(`${postsPath(orgId)}/${postId}`).get(),
      db.doc(`organizations/${orgId}`).get(),
    ])
    const authorId = (postSnap.data()?.authorId as string | undefined) ?? ''
    const orgName = (orgSnap.data()?.name as string | undefined) ?? 'Nuroo'

    const toStaff = from === 'parent'
    const targets = toStaff ? await staffToNotify(db, orgId, authorId) : [parentUid]

    await dispatchToMany(
      targets.filter((uid) => uid && uid !== senderUid),
      {
        orgId,
        role: toStaff ? 'specialist' : 'parent',
        type: 'post_reply',
        category: 'messages',
        title: toStaff ? 'Nuroo' : orgName,
        body: toStaff
          ? 'Родитель ответил на публикацию. Нажмите, чтобы открыть.'
          : 'Организация ответила на ваше сообщение. Нажмите, чтобы открыть.',
        metadata: {
          orgId,
          postId,
          deepLink: toStaff ? `/b2b/news?post=${postId}` : `/organizations/${orgId}/feed/${postId}`,
        },
        channel: 'both',
        dedupKey: `post_reply:${messageId}`,
      }
    )
  } catch (err) {
    log.error({ err, orgId, postId }, 'Failed to notify about a private reply')
  }
}
