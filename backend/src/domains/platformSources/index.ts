import type { FastifyPluginAsync } from 'fastify'

import { platformSourcesRoutes } from './platformSources.routes.js'

export const platformSourcesDomain: FastifyPluginAsync = async (fastify) => {
  await fastify.register(platformSourcesRoutes)
}
