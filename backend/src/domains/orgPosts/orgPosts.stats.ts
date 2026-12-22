import { isArchived, toDate, knownPostType, type PostType } from './orgPosts.service.js'

/**
 * How many posts a centre has published: the numbers over the news feed.
 *
 *   feed    : what parents see now (pinned posts included), in total, this month and by kind
 *   archive : posts that left the feed (put away by hand, or older than the archive cutoff)
 *
 * Deleted posts count nowhere. Pure: the route reads the documents, this counts them.
 */
export interface PostStats {
  feed: { total: number; thisMonth: number; byType: Record<PostType, number> }
  archive: { total: number }
}

export function summarizePosts(
  docs: FirebaseFirestore.DocumentData[],
  now: Date,
  monthStart: Date
): PostStats {
  const stats: PostStats = {
    feed: {
      total: 0,
      thisMonth: 0,
      byType: { announcement: 0, activity_update: 0, child_update: 0 },
    },
    archive: { total: 0 },
  }
  for (const data of docs) {
    if (data.deletedAt) continue
    if (isArchived(data, now)) {
      stats.archive.total += 1
      continue
    }
    stats.feed.total += 1
    stats.feed.byType[knownPostType(data.type)] += 1
    if (toDate(data.createdAt).getTime() >= monthStart.getTime()) stats.feed.thisMonth += 1
  }
  return stats
}

/** The `monthStart` the client sent (its local month), or the first of this month in UTC. */
export function parseMonthStart(raw: string | undefined, now: Date): Date {
  if (raw) {
    const parsed = new Date(raw)
    // a month start is never in the future, nor more than a month and a bit back
    const age = now.getTime() - parsed.getTime()
    if (!Number.isNaN(parsed.getTime()) && age >= 0 && age <= 32 * 24 * 60 * 60 * 1000) {
      return parsed
    }
  }
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}
