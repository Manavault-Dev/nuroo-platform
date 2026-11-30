import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgAdmin, memberBranchScope } from '../../infrastructure/auth/rbac.js'
import { getInvoice, InvoiceNotFoundError } from './invoice.service.js'
import { recordRefund, RefundRejectedError } from './invoiceRefund.service.js'
import {
  MAX_REASON_LENGTH,
  REFUND_METHODS,
  REQUEST_ID_RE,
  type RefundMethod,
} from './invoiceRefunds.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const REJECTIONS = {
  NOT_PAID: [409, 'Only a paid invoice can be refunded'],
  INVALID_AMOUNT: [400, 'The refund amount must be greater than zero'],
  REASON_REQUIRED: [400, `Give a reason (up to ${MAX_REASON_LENGTH} characters)`],
  EXCEEDS_PAID: [409, 'The refund is more than what is left to give back'],
  TOO_MANY_REFUNDS: [409, 'Too many refunds on one invoice'],
} as const

export const invoiceRefundRoutes: FastifyPluginAsync = async (fastify) => {
  // POST /orgs/:orgId/invoices/:invoiceId/refunds — record a refund made outside Nuroo
  fastify.post<{
    Params: { orgId: string; invoiceId: string }
    Body: { requestId: string; amount: number; reason: string; method: RefundMethod }
  }>(
    '/orgs/:orgId/invoices/:invoiceId/refunds',
    {
      schema: {
        tags: ['Payments'],
        summary:
          'Record a refund of a paid invoice (organization admins). The money is returned outside Nuroo',
        body: {
          type: 'object',
          required: ['requestId', 'amount', 'reason', 'method'],
          additionalProperties: false,
          properties: {
            requestId: { type: 'string', pattern: REQUEST_ID_RE.source },
            amount: { type: 'number', exclusiveMinimum: 0 },
            reason: { type: 'string', minLength: 1, maxLength: MAX_REASON_LENGTH },
            method: { type: 'string', enum: [...REFUND_METHODS] },
          },
        },
        response: {
          400: errorSchema,
          401: errorSchema,
          403: errorSchema,
          404: errorSchema,
          409: errorSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, invoiceId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope) {
        const existing = await getInvoice(db, orgId, invoiceId)
        if (existing && (existing.branchId ?? null) !== scope) {
          return reply.code(403).send({ error: 'Invoice belongs to a different branch' })
        }
      }

      try {
        const { invoice, duplicate } = await recordRefund(db, orgId, invoiceId, {
          ...request.body,
          actorId: request.user!.uid,
        })
        if (!duplicate) {
          fastify.log.info({ event: 'invoice_refund_recorded', orgId, invoiceId })
        }
        return reply.code(duplicate ? 200 : 201).send({ ok: true, invoice, duplicate })
      } catch (err) {
        if (err instanceof InvoiceNotFoundError) {
          return reply.code(404).send({ error: 'Invoice not found', code: 'INVOICE_NOT_FOUND' })
        }
        if (err instanceof RefundRejectedError) {
          const [status, message] = REJECTIONS[err.code]
          return reply.code(status).send({ error: message, code: err.code, left: err.left })
        }
        fastify.log.error({ event: 'invoice_refund_failed', orgId, invoiceId })
        return reply.code(500).send({ error: 'Failed to record the refund', code: 'REFUND_FAILED' })
      }
    }
  )
}
