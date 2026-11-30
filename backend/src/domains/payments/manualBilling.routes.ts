import type { FastifyPluginAsync } from 'fastify'
import * as Sentry from '@sentry/node'
import admin from 'firebase-admin'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requirePlatformAdmin } from '../../infrastructure/auth/rbac.js'
import { PLAN_IDS, type PlanId } from '../payments/planLimits.js'

function parseActiveUntil(dateStr: string): Date | null {
  const d = new Date(dateStr + 'T23:59:59Z')
  return isNaN(d.getTime()) ? null : d
}

export const manualBillingRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post<{
    Params: { orgId: string }
    Body: { plan: PlanId; activeUntil: string; note?: string }
  }>(
    '/orgs/:orgId/billing/manual-activate',
    {
      schema: {
        body: {
          type: 'object',
          required: ['plan', 'activeUntil'],
          properties: {
            plan: { type: 'string', enum: [...PLAN_IDS] },
            activeUntil: { type: 'string', format: 'date' },
            note: { type: 'string', maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      await requirePlatformAdmin(request, reply)
      if (reply.sent) return

      const { orgId } = request.params
      const { plan, activeUntil, note } = request.body

      const activeUntilDate = parseActiveUntil(activeUntil)
      if (!activeUntilDate) {
        return reply.code(400).send({ error: 'Invalid activeUntil date', code: 'INVALID_DATE' })
      }
      if (activeUntilDate <= new Date()) {
        return reply
          .code(400)
          .send({ error: 'activeUntil must be a future date', code: 'PAST_DATE' })
      }

      const db = getFirestore()
      const orgSnap = await db.collection('organizations').doc(orgId).get()
      if (!orgSnap.exists) {
        return reply.code(404).send({ error: 'Organization not found', code: 'ORG_NOT_FOUND' })
      }

      const now = admin.firestore.Timestamp.now()
      const currentPeriodEnd = admin.firestore.Timestamp.fromDate(activeUntilDate)

      await db
        .collection('organizations')
        .doc(orgId)
        .set(
          {
            billing: {
              status: 'manual_active',
              provider: 'manual',
              plan,
              currentPeriodEnd,
              updatedAt: now,
            },
          },
          { merge: true }
        )

      await db
        .collection('organizations')
        .doc(orgId)
        .collection('billingAuditLog')
        .add({
          event: 'billing_manual_activated',
          plan,
          activeUntil: currentPeriodEnd,
          note: note ?? null,
          activatedBy: request.user?.uid ?? 'platform_admin',
          createdAt: now,
        })

      fastify.log.info({ event: 'billing_manual_activated', orgId, plan, activeUntil })
      Sentry.addBreadcrumb({
        category: 'billing',
        message: 'billing_manual_activated',
        level: 'info',
        data: { orgId, plan, activeUntil },
      })

      return reply.code(200).send({ ok: true, status: 'manual_active', plan, currentPeriodEnd })
    }
  )

  fastify.post<{
    Params: { orgId: string }
    Body: { activeUntil: string; note?: string }
  }>(
    '/orgs/:orgId/billing/manual-extend',
    {
      schema: {
        body: {
          type: 'object',
          required: ['activeUntil'],
          properties: {
            activeUntil: { type: 'string', format: 'date' },
            note: { type: 'string', maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      await requirePlatformAdmin(request, reply)
      if (reply.sent) return

      const { orgId } = request.params
      const { activeUntil, note } = request.body

      const activeUntilDate = parseActiveUntil(activeUntil)
      if (!activeUntilDate) {
        return reply.code(400).send({ error: 'Invalid activeUntil date', code: 'INVALID_DATE' })
      }
      if (activeUntilDate <= new Date()) {
        return reply
          .code(400)
          .send({ error: 'activeUntil must be a future date', code: 'PAST_DATE' })
      }

      const db = getFirestore()
      const orgSnap = await db.collection('organizations').doc(orgId).get()
      if (!orgSnap.exists) {
        return reply.code(404).send({ error: 'Organization not found', code: 'ORG_NOT_FOUND' })
      }

      const now = admin.firestore.Timestamp.now()
      const currentPeriodEnd = admin.firestore.Timestamp.fromDate(activeUntilDate)

      await db
        .collection('organizations')
        .doc(orgId)
        .set(
          { billing: { status: 'manual_active', currentPeriodEnd, updatedAt: now } },
          { merge: true }
        )

      await db
        .collection('organizations')
        .doc(orgId)
        .collection('billingAuditLog')
        .add({
          event: 'billing_manual_extended',
          activeUntil: currentPeriodEnd,
          note: note ?? null,
          extendedBy: request.user?.uid ?? 'platform_admin',
          createdAt: now,
        })

      fastify.log.info({ event: 'billing_manual_extended', orgId, activeUntil })
      Sentry.addBreadcrumb({
        category: 'billing',
        message: 'billing_manual_extended',
        level: 'info',
        data: { orgId, activeUntil },
      })

      return reply.code(200).send({ ok: true, status: 'manual_active', currentPeriodEnd })
    }
  )
  // ── Early Access Mode (free pilot access, no subscription needed) ──────────
  fastify.put<{
    Params: { orgId: string }
    Body: { enabled: boolean; endsAt?: string | null; note?: string }
  }>(
    '/orgs/:orgId/billing/early-access',
    {
      schema: {
        body: {
          type: 'object',
          required: ['enabled'],
          properties: {
            enabled: { type: 'boolean' },
            endsAt: { type: ['string', 'null'], format: 'date' },
            note: { type: 'string', maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      await requirePlatformAdmin(request, reply)
      if (reply.sent) return

      const { orgId } = request.params
      const { enabled, endsAt, note } = request.body

      let endsAtDate: Date | null = null
      let endsAtTimestamp: admin.firestore.Timestamp | null = null
      if (enabled && endsAt) {
        endsAtDate = parseActiveUntil(endsAt)
        if (!endsAtDate) {
          return reply.code(400).send({ error: 'Invalid endsAt date', code: 'INVALID_DATE' })
        }
        if (endsAtDate <= new Date()) {
          return reply.code(400).send({ error: 'endsAt must be a future date', code: 'PAST_DATE' })
        }
        endsAtTimestamp = admin.firestore.Timestamp.fromDate(endsAtDate)
      }

      const db = getFirestore()
      const orgRef = db.collection('organizations').doc(orgId)
      const orgSnap = await orgRef.get()
      if (!orgSnap.exists) {
        return reply.code(404).send({ error: 'Organization not found', code: 'ORG_NOT_FOUND' })
      }

      const now = admin.firestore.Timestamp.now()
      const actor = request.user?.uid ?? 'platform_admin'

      // Only the early-access block changes. Subscription fields, members and
      // all organization data stay exactly as they are.
      await orgRef.set(
        {
          earlyAccess: {
            enabled,
            endsAt: enabled ? endsAtTimestamp : null,
            note: note ?? null,
            grantedBy: actor,
            updatedAt: now,
            // A new grant restarts the "ending soon" reminders.
            ...(enabled ? { reminderSentFor: null } : {}),
          },
        },
        { merge: true }
      )

      await orgRef.collection('billingAuditLog').add({
        event: enabled ? 'early_access_granted' : 'early_access_revoked',
        endsAt: enabled ? endsAtTimestamp : null,
        note: note ?? null,
        actedBy: actor,
        createdAt: now,
      })

      fastify.log.info({ event: 'early_access_changed', orgId, enabled, endsAt })
      Sentry.addBreadcrumb({
        category: 'billing',
        message: enabled ? 'early_access_granted' : 'early_access_revoked',
        level: 'info',
        data: { orgId, enabled, endsAt },
      })

      return reply.code(200).send({
        ok: true,
        earlyAccess: {
          enabled,
          endsAt: enabled && endsAtDate ? endsAtDate.toISOString() : null,
        },
      })
    }
  )

  // Overview for the admin panel: who is on what, who has free access.
  fastify.get('/admin/billing/overview', async (request, reply) => {
    await requirePlatformAdmin(request, reply)
    if (reply.sent) return

    reply.header('Cache-Control', 'no-store')
    const snap = await getFirestore().collection('organizations').get()
    const iso = (v: unknown): string | null => {
      const d =
        v && typeof (v as { toDate?: () => Date }).toDate === 'function'
          ? (v as { toDate: () => Date }).toDate()
          : null
      return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null
    }

    const orgs = snap.docs
      .map((doc) => {
        const data = doc.data()
        const early = (data.earlyAccess ?? {}) as Record<string, unknown>
        return {
          orgId: doc.id,
          name: typeof data.name === 'string' ? data.name : doc.id,
          status: typeof data.status === 'string' ? data.status : null,
          billingStatus: (data.billing?.status as string | undefined) ?? null,
          plan: (data.billing?.plan as string | undefined) ?? null,
          trialEndsAt: iso(data.billing?.trialEndsAt),
          currentPeriodEnd: iso(data.billing?.currentPeriodEnd),
          earlyAccess: {
            enabled: early.enabled === true,
            endsAt: iso(early.endsAt),
            note: typeof early.note === 'string' ? early.note : null,
          },
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name))

    return reply.code(200).send({ ok: true, orgs })
  })
}
