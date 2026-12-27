import type { FastifyPluginAsync } from 'fastify'
import { orgPostsRoute } from './orgPosts.routes.js'
import { orgPostsArchiveRoute } from './orgPosts.archiveRoutes.js'
import { orgPostsStatsRoute } from './orgPosts.statsRoutes.js'
import { parentFeedRoute } from './parentFeed.routes.js'
import { orgPostsMediaRoute } from './orgPosts.mediaRoutes.js'
import { orgPostsVideoRoute } from './orgPosts.videoRoutes.js'
import { parentEngagementRoute } from './parentEngagement.routes.js'
import { staffEngagementRoute } from './staffEngagement.routes.js'
import { parentRepliesRoute } from './parentReplies.routes.js'
import { staffRepliesRoute } from './staffReplies.routes.js'
import { parentTranslateRoute } from './parentTranslate.routes.js'
import { orgPostsWritingRoute } from './orgPosts.writingRoutes.js'

export const orgPostsDomain: FastifyPluginAsync = async (fastify) => {
  await fastify.register(orgPostsRoute)
  await fastify.register(orgPostsArchiveRoute)
  await fastify.register(orgPostsStatsRoute)
  await fastify.register(orgPostsMediaRoute)
  await fastify.register(orgPostsVideoRoute)
  await fastify.register(parentFeedRoute)
  await fastify.register(parentEngagementRoute)
  await fastify.register(staffEngagementRoute)
  await fastify.register(parentRepliesRoute)
  await fastify.register(staffRepliesRoute)
  await fastify.register(parentTranslateRoute)
  await fastify.register(orgPostsWritingRoute)
}
