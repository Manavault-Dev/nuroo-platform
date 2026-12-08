import type { FastifyPluginAsync } from 'fastify'

import { platformMetricsRoutes } from './platformMetrics.routes.js'

export const platformMetricsDomain: FastifyPluginAsync = async (fastify) => {
  await fastify.register(platformMetricsRoutes)
}
