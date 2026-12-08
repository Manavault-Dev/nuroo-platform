import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import { docToInvoice, getInvoice } from './invoice.service.js'
import { checkDelete, deleteInvoiceAndHistory } from './invoiceDelete.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const WRITE_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } } as const

const REFUSALS = {
  HAS_PAYMENTS: 'Money was paid on this invoice, so it cannot be deleted',
  PLAN_CHARGE:
    "This charge comes from the child's plan. To skip a month set its amount to 0; to stop, remove the plan.",
  HAS_REFUNDS: 'Money was refunded on this invoice, so it cannot be deleted',
} as const

export const invoiceDeleteRoutes: FastifyPluginAsync = async (fastify) => {
  // ── DELETE /orgs/:orgId/invoices/:invoiceId — an invoice nobody paid, removed for good ──
  fastify.delete<{ Params: { orgId: string; invoiceId: string } }>(
    '/orgs/:orgId/invoices/:invoiceId',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: 'Delete an invoice that has no payments or refunds (organization admins)',
        params: {
          type: 'object',
          required: ['orgId', 'invoiceId'],
          properties: { orgId: { type: 'string' }, invoiceId: { type: 'string' } },
        },
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema, 409: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, invoiceId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const invoice = await getInvoice(db, orgId, invoiceId)
      const scope = memberBranchScope(member)
      if (!invoice || (scope && (invoice.branchId ?? null) !== scope)) {
        return reply.code(404).send({ error: 'Invoice not found', code: 'INVOICE_NOT_FOUND' })
      }
      const check = checkDelete(invoice)
      if (check.ok === false) {
        return reply.code(409).send({ error: REFUSALS[check.code], code: check.code })
      }

      await deleteInvoiceAndHistory(db, orgId, invoice)
      writeAudit({
        db,
        orgId,
        entityType: 'invoice',
        entityId: invoiceId,
        action: 'invoice.deleted',
        actorId: member.uid,
        actorRole: 'org_admin',
        before: { amount: invoice.amount, status: invoice.status, dueDate: invoice.dueDate },
      })
      return { ok: true }
    }
  )

  // ── POST /orgs/:orgId/invoices/delete-canceled — clear out every canceled invoice at once ──
  fastify.post<{ Params: { orgId: string } }>(
    '/orgs/:orgId/invoices/delete-canceled',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: 'Delete all canceled invoices of the organization (organization admins)',
        params: { type: 'object', required: ['orgId'], properties: { orgId: { type: 'string' } } },
        response: { 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      const snap = await db
        .collection(`organizations/${orgId}/invoices`)
        .where('status', '==', 'canceled')
        .limit(500)
        .get()

      let deleted = 0
      for (const doc of snap.docs) {
        const invoice = docToInvoice(doc)
        if (scope && (invoice.branchId ?? null) !== scope) continue
        if (checkDelete(invoice).ok === false) continue
        await deleteInvoiceAndHistory(db, orgId, invoice)
        deleted += 1
      }
      if (deleted > 0) {
        writeAudit({
          db,
          orgId,
          entityType: 'invoice',
          entityId: 'canceled',
          action: 'invoice.deleted',
          actorId: member.uid,
          actorRole: 'org_admin',
          after: { count: deleted, bulk: true },
        })
      }
      return { ok: true, deleted, moreRemain: snap.docs.length === 500 }
    }
  )
}
