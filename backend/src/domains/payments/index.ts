import type { FastifyPluginAsync } from 'fastify'
import { invoiceRoutes } from './invoice.routes.js'
import { invoiceReportRoutes } from './invoiceReport.routes.js'
import { invoiceRefundRoutes } from './invoiceRefund.routes.js'
import { invoiceReceiptRoutes } from './invoiceReceipt.routes.js'
import { invoicePaymentsRoutes } from './invoicePayments.routes.js'
import { invoiceDeleteRoutes } from './invoiceDelete.routes.js'
import { paymentBoardRoutes } from './board/board.routes.js'
import { vacationRoutes } from './board/vacation.routes.js'
import { billingCronRoutes } from './billingCron.routes.js'
import { billingRemindersRoutes } from './billingReminders.routes.js'
import { billingReconciliationRoutes } from './billingReconciliation.routes.js'
import { providerConfigRoutes } from './providerConfig.routes.js'
import { webhookRoutes } from './webhook.routes.js'
import { billingProfileRoutes } from './billingProfile.routes.js'
import { subscriptionRoutes } from './subscription.routes.js'
import { stripeWebhookRoutes } from './stripeWebhook.routes.js'
import { manualBillingRoutes } from './manualBilling.routes.js'
import { paymentsRoutes } from './payments.routes.js'

export const paymentsDomain: FastifyPluginAsync = async (fastify) => {
  await fastify.register(invoiceRoutes)
  await fastify.register(invoiceReportRoutes)
  await fastify.register(invoiceRefundRoutes)
  await fastify.register(invoiceReceiptRoutes)
  await fastify.register(invoicePaymentsRoutes)
  await fastify.register(invoiceDeleteRoutes)
  await fastify.register(paymentBoardRoutes)
  await fastify.register(vacationRoutes)
  await fastify.register(billingCronRoutes)
  await fastify.register(billingRemindersRoutes)
  await fastify.register(billingReconciliationRoutes)
  await fastify.register(providerConfigRoutes)
  await fastify.register(webhookRoutes)
  await fastify.register(billingProfileRoutes)
  await fastify.register(subscriptionRoutes)
  await fastify.register(stripeWebhookRoutes)
  await fastify.register(manualBillingRoutes)
  await fastify.register(paymentsRoutes)
}

// Re-export plan utilities used across domains
export * from './planLimits.js'
export * from './payments.service.js'
export * from './payments.repository.js'
export * from './payments.schema.js'
