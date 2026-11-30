import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember, memberBranchScope } from '../../infrastructure/auth/rbac.js'
import { getInvoice } from './invoice.service.js'
import { buildReceipt } from './invoiceReceipt.js'
import { nameRows } from './invoiceReport.routes.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

async function loadReceipt(orgId: string, invoiceId: string) {
  const db = getFirestore()
  const invoice = await getInvoice(db, orgId, invoiceId)
  if (!invoice) return { error: 404 as const, invoice: null }
  if (invoice.status !== 'paid') return { error: 409 as const, invoice }
  const [row] = await nameRows(db, orgId, [invoice])
  const org = await db.doc(`organizations/${orgId}`).get()
  return {
    error: null,
    invoice,
    receipt: buildReceipt({
      invoice,
      orgName: String(org.data()?.name ?? ''),
      parentName: row.parentName,
      childName: row.childName,
    }),
  }
}

export const invoiceReceiptRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /orgs/:orgId/invoices/:invoiceId/receipt — for the organization's staff
  fastify.get<{ Params: { orgId: string; invoiceId: string } }>(
    '/orgs/:orgId/invoices/:invoiceId/receipt',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Receipt (confirmation of payment) for a paid invoice',
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema, 409: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, invoiceId } = request.params
      const member = await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const result = await loadReceipt(orgId, invoiceId)
      if (result.error === 404) {
        return reply.code(404).send({ error: 'Invoice not found', code: 'INVOICE_NOT_FOUND' })
      }
      const scope = memberBranchScope(member)
      if (scope && (result.invoice.branchId ?? null) !== scope) {
        return reply.code(403).send({ error: 'Invoice belongs to a different branch' })
      }
      if (result.error === 409) {
        return reply.code(409).send({ error: 'The invoice is not paid', code: 'NOT_PAID' })
      }
      return { ok: true, receipt: result.receipt }
    }
  )

  // GET /api/parent/invoices/:orgId/:invoiceId/receipt — a parent's own receipt
  fastify.get<{ Params: { orgId: string; invoiceId: string } }>(
    '/api/parent/invoices/:orgId/:invoiceId/receipt',
    {
      schema: {
        tags: ['Payments'],
        summary: "A parent's receipt for an invoice they paid",
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema, 409: errorSchema },
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
      const { orgId, invoiceId } = request.params

      const result = await loadReceipt(orgId, invoiceId)
      if (result.error === 404) {
        return reply.code(404).send({ error: 'Invoice not found', code: 'INVOICE_NOT_FOUND' })
      }
      // another parent's invoice looks exactly like one that does not exist
      if (result.invoice.parentId !== request.user.uid) {
        return reply.code(404).send({ error: 'Invoice not found', code: 'INVOICE_NOT_FOUND' })
      }
      if (result.error === 409) {
        return reply.code(409).send({ error: 'The invoice is not paid', code: 'NOT_PAID' })
      }
      return { ok: true, receipt: result.receipt }
    }
  )
}
