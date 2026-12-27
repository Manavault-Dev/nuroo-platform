import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { hasUpcomingSlot } from './readiness.routes.js'
import {
  evaluateBookingSetup,
  type SetupOrg,
  type SetupSpecialistProfile,
} from './bookingSetup.service.js'

const RATE = { max: 60, timeWindow: '1 minute' }

export const bookingSetupRoute: FastifyPluginAsync = async (fastify) => {
  const db = getFirestore()

  /**
   * GET /orgs/:orgId/booking-setup — for the centre's own team.
   *
   * Everything the public readiness check hides: which prerequisite is missing, whether the
   * services/schedules exist but belong to people who left the team, and how complete the
   * centre's and specialists' marketplace profiles are.
   */
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/booking-setup',
    {
      config: { rateLimit: RATE },
      schema: {
        tags: ['Booking'],
        summary: 'Why online booking is on or off for this organization, and what to fix',
        params: {
          type: 'object',
          required: ['orgId'],
          properties: { orgId: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
      const { orgId } = request.params
      await requireOrgMember(request, reply, orgId)
      if (reply.sent) return

      const [orgSnap, membersSnap, servicesSnap, availabilitySnap] = await Promise.all([
        db.doc(`organizations/${orgId}`).get(),
        db.collection(`organizations/${orgId}/members`).get(),
        db.collection(`organizations/${orgId}/specialistServices`).get(),
        db.collection(`organizations/${orgId}/specialistAvailability`).get(),
      ])
      if (!orgSnap.exists) return reply.code(404).send({ error: 'Organization not found' })

      const members = membersSnap.docs.map((d) => ({
        id: d.id,
        status: (d.data().status as string | undefined) ?? null,
      }))
      const services = servicesSnap.docs.map((d) => {
        const data = d.data()
        return { specialistId: String(data.specialistId ?? ''), isActive: data.isActive === true }
      })
      const scheduleOwnerIds = availabilitySnap.docs.map((d) => d.id)

      const activeIds = members.filter((m) => !m.status || m.status === 'active').map((m) => m.id)
      const profileSnaps = await Promise.all(
        activeIds.map((id) => db.doc(`specialists/${id}`).get())
      )
      const profiles: Record<string, SetupSpecialistProfile | null> = {}
      activeIds.forEach((id, i) => {
        const snap = profileSnaps[i]
        profiles[id] = snap.exists ? (snap.data() as SetupSpecialistProfile) : null
      })

      // An open slot only counts for someone who is on the team and has an active service.
      const bookable = new Set(
        services
          .filter((s) => s.isActive && activeIds.includes(s.specialistId))
          .map((s) => s.specialistId)
      )
      let hasOpenSlot = false
      for (const id of bookable) {
        if (scheduleOwnerIds.includes(id) && (await hasUpcomingSlot(db, orgId, id))) {
          hasOpenSlot = true
          break
        }
      }

      const setup = evaluateBookingSetup({
        org: orgSnap.data() as SetupOrg,
        members,
        services,
        scheduleOwnerIds,
        profiles,
        hasOpenSlot,
      })

      // Team members' ids are the only thing returned about them: the web already has the names.
      return { ok: true, ...setup }
    }
  )
}
