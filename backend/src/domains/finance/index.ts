import type { FastifyPluginAsync } from 'fastify'
import { financeRoute, reportsRoute } from './finance.routes.js'
import { attendanceBoardRoutes } from './attendanceBoard.routes.js'

export const financeDomain: FastifyPluginAsync = async (fastify) => {
  await fastify.register(financeRoute)
  await fastify.register(reportsRoute)
  await fastify.register(attendanceBoardRoutes)
}
