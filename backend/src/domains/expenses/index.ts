import type { FastifyPluginAsync } from 'fastify'
import { expenseCategoriesRoutes } from './expenseCategories.routes.js'
import { expenseReceiptsRoutes } from './expenseReceipts.routes.js'
import { expensesRoutes } from './expenses.routes.js'
import { financeSummaryRoutes } from './financeSummary.routes.js'
import { recurringExpensesRoutes } from './recurringExpenses.routes.js'

export const expensesDomain: FastifyPluginAsync = async (fastify) => {
  await fastify.register(expenseCategoriesRoutes)
  await fastify.register(expensesRoutes)
  await fastify.register(expenseReceiptsRoutes)
  await fastify.register(recurringExpensesRoutes)
  await fastify.register(financeSummaryRoutes)
}
