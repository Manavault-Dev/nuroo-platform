import type { FastifyPluginAsync } from 'fastify'

import { platformAccountsRoutes } from './platformAccounts.routes.js'

export const platformAccountsDomain: FastifyPluginAsync = async (fastify) => {
  await fastify.register(platformAccountsRoutes)
}
