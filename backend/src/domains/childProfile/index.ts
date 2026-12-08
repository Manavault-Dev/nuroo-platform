import type { FastifyPluginAsync } from 'fastify'
import { childProfileRoutes } from './childProfile.routes.js'
import { developmentRoutes } from './development.routes.js'

export const childProfileDomain: FastifyPluginAsync = async (fastify) => {
  await fastify.register(childProfileRoutes)
  await fastify.register(developmentRoutes)
}
