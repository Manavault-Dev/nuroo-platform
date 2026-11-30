import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { listOpenIncidents, resolvePaymentIncident } from './paymentIncidents.js'
import { reconcileOrgInvoices } from './invoiceReconciliation.service.js'
import { checkOrgHasFeature } from './planLimits.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

/** Checking payments against the provider: what the last check found, and run one now. */
export const billingReconciliationRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET — the last check and what is still open ───────────────────────────
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/billing/reconciliation',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Result of the last check against the payment provider (organization admins)',
        response: { 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const db = getFirestore()

      const last = await db
        .collection(`organizations/${orgId}/reconciliationRuns`)
        .orderBy('at', 'desc')
        .limit(1)
        .get()
      const run = last.docs[0]?.data()
      const at = run?.at?.toDate ? run.at.toDate() : run?.at ? new Date(run.at) : null

      return {
        ok: true,
        lastRun: run ? { ...run, at: at ? at.toISOString() : null } : null,
        incidents: await listOpenIncidents(db, orgId),
      }
    }
  )

  // ── POST — check now ──────────────────────────────────────────────────────
  fastify.post<{ Params: { orgId: string } }>(
    '/orgs/:orgId/billing/reconcile',
    {
      config: { rateLimit: { max: 3, timeWindow: '1 minute' } },
      schema: {
        tags: ['Payments'],
        summary: 'Check the organization’s payments against the provider now (organization admins)',
        response: { 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const feature = await checkOrgHasFeature(orgId, 'finance')
      if (!feature.ok) {
        return reply
          .code(403)
          .send({ error: feature.error ?? 'Not available', code: 'PLAN_UPGRADE_REQUIRED' })
      }
      const result = await reconcileOrgInvoices(getFirestore(), orgId)
      return { ok: true, result }
    }
  )

  // ── POST — a person has dealt with an incident ────────────────────────────
  fastify.post<{ Params: { orgId: string; incidentId: string } }>(
    '/orgs/:orgId/billing/incidents/:incidentId/resolve',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Mark a payment problem as dealt with (organization admins)',
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, incidentId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const ok = await resolvePaymentIncident(getFirestore(), orgId, incidentId, member.uid)
      // Missing and "someone else's" answer the same: nothing is revealed about other organizations.
      if (!ok)
        return reply.code(404).send({ error: 'Incident not found', code: 'INCIDENT_NOT_FOUND' })
      return { ok: true }
    }
  )
}
