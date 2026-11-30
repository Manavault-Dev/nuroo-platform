import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { REMINDER_STAGES } from './invoiceReminders.js'
import { remindersEnabled } from './invoiceReminders.service.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

/** The organization's own switch for automatic payment reminders (on unless turned off). */
export const billingRemindersRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/billing/reminders',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Are automatic payment reminders on, and when they are sent (organization admins)',
        response: { 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      return {
        ok: true,
        enabled: await remindersEnabled(getFirestore(), orgId),
        // days from the due date: negative before it, positive after
        schedule: REMINDER_STAGES.map((s) => s.offset),
      }
    }
  )

  fastify.put<{ Params: { orgId: string }; Body: { enabled: boolean } }>(
    '/orgs/:orgId/billing/reminders',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Turn automatic payment reminders on or off (organization admins)',
        body: {
          type: 'object',
          required: ['enabled'],
          additionalProperties: false,
          properties: { enabled: { type: 'boolean' } },
        },
        response: { 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      await getFirestore()
        .doc(`organizations/${orgId}`)
        .update({
          billingReminders: {
            enabled: request.body.enabled,
            updatedBy: member.uid,
            updatedAt: new Date(),
          },
        })
      return { ok: true, enabled: request.body.enabled }
    }
  )
}
