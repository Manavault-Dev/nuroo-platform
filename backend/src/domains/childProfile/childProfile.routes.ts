import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import {
  errorSchema,
  orgParamsSchema,
  readBody,
  WRITE_RATE_LIMIT,
} from '../expenses/expenseHttp.js'
import { loadGroups } from '../finance/attendanceBoard.js'
import { getSpecialistDisplayName } from '../groups/groups.service.js'
import { docToVacation } from '../payments/board/vacation.js'
import { childAccess, childParams } from './profileAccess.js'
import {
  catalogSchema,
  DEFAULT_PROGRAM_CLASSES,
  enrollmentSchema,
  programSchema,
} from './profileModel.js'

const CHILD = (orgId: string, childId: string) => `organizations/${orgId}/children/${childId}`
const PROGRAM_DOC = (orgId: string) => `organizations/${orgId}/settings/program`

/** The classes an organization offers: what it set, or the usual ones. */
async function loadCatalog(orgId: string): Promise<string[]> {
  const snap = await getFirestore().doc(PROGRAM_DOC(orgId)).get()
  const classes = snap.data()?.classes
  return Array.isArray(classes) && classes.length > 0
    ? classes.filter((c): c is string => typeof c === 'string')
    : [...DEFAULT_PROGRAM_CLASSES]
}

const dateOf = (v: unknown): string | null =>
  typeof (v as { toDate?: () => Date })?.toDate === 'function'
    ? (v as { toDate: () => Date }).toDate().toISOString().slice(0, 10)
    : null

export const childProfileRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET …/children/:childId/placement — admission, group, teacher, programme ──
  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/placement',
    {
      schema: {
        tags: ['Children'],
        summary: 'Where a child is: admission day, group, teacher and programme classes',
        params: childParams,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      const db = getFirestore()

      const [snap, groups, catalog] = await Promise.all([
        db.doc(CHILD(orgId, childId)).get(),
        loadGroups(db, orgId, who.member),
        loadCatalog(orgId),
      ])
      const data = snap.data() ?? {}
      const mine = groups.filter((g) => g.childIds.includes(childId))
      const teacherId =
        mine[0]?.ownerId ?? (data.assignedSpecialistId as string | null | undefined) ?? null
      const teacherName = mine[0]?.ownerName
        ? mine[0].ownerName
        : teacherId
          ? await getSpecialistDisplayName(db, teacherId)
          : null

      return {
        ok: true,
        enrolledAt: typeof data.enrolledAt === 'string' ? data.enrolledAt : null,
        /** when they joined the organization in the system, as a hint for the admission day */
        joinedAt: dateOf(data.createdAt) ?? dateOf(data.assignedAt),
        groups: mine.map((g) => ({
          id: g.id,
          name: g.name,
          color: g.color,
          ownerId: g.ownerId,
          ownerName: g.ownerName,
        })),
        teacher: teacherId ? { id: teacherId, name: teacherName } : null,
        program: Array.isArray(data.program)
          ? data.program.filter((c: unknown): c is string => typeof c === 'string')
          : [],
        catalog,
        vacation: docToVacation(data),
      }
    }
  )

  // ── PUT …/children/:childId/enrollment — the day the child was admitted ──
  fastify.put<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/enrollment',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Set (or clear) the day a child was admitted',
        params: childParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      if (!who.isAdmin) {
        return reply.code(403).send({ error: 'Only admins can do this', code: 'FORBIDDEN' })
      }
      const body = readBody(enrollmentSchema, request.body, reply)
      if (!body) return
      const db = getFirestore()
      await db
        .doc(CHILD(orgId, childId))
        .set({ enrolledAt: body.enrolledAt, updatedAt: new Date() }, { merge: true })
      writeAudit({
        db,
        orgId,
        entityType: 'child',
        entityId: childId,
        action: 'child.enrollment_set',
        actorId: who.member.uid,
        actorRole: 'org_admin',
        after: { enrolledAt: body.enrolledAt },
      })
      return { ok: true, enrolledAt: body.enrolledAt }
    }
  )

  // ── PUT …/children/:childId/program — the classes this child's programme includes ──
  fastify.put<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/program',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: "Set the classes included in a child's programme",
        params: childParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      if (!who.isAdmin) {
        return reply.code(403).send({ error: 'Only admins can do this', code: 'FORBIDDEN' })
      }
      const body = readBody(programSchema, request.body, reply)
      if (!body) return
      const db = getFirestore()
      await db
        .doc(CHILD(orgId, childId))
        .set({ program: body.classes, updatedAt: new Date() }, { merge: true })

      // a class typed in for this child is offered to the next one too
      const catalog = await loadCatalog(orgId)
      const added = body.classes.filter((c) => !catalog.includes(c))
      if (added.length > 0) {
        await db
          .doc(PROGRAM_DOC(orgId))
          .set({ classes: [...catalog, ...added], updatedAt: new Date() }, { merge: true })
      }
      return { ok: true, program: body.classes, catalog: [...catalog, ...added] }
    }
  )

  // ── PUT /orgs/:orgId/program-classes — the organization's list of classes ──
  fastify.put<{ Params: { orgId: string }; Body: unknown }>(
    '/orgs/:orgId/program-classes',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Set the classes an organization offers in its programmes',
        params: orgParamsSchema,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(catalogSchema, request.body, reply)
      if (!body) return
      await getFirestore()
        .doc(PROGRAM_DOC(orgId))
        .set({ classes: body.classes, updatedAt: new Date(), updatedBy: member.uid })
      return { ok: true, catalog: body.classes }
    }
  )

  // ── GET …/children/:childId/attendance — every marked day of one child ──
  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/attendance',
    {
      schema: {
        tags: ['Attendance'],
        summary: 'The days of one child that were marked present, absent or late',
        params: childParams,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      const db = getFirestore()
      const snap = await db
        .collection(`organizations/${orgId}/attendance`)
        .where('childId', '==', childId)
        .get()
      const days = snap.docs
        .map((d) => d.data())
        .filter(
          (d) => ['present', 'absent', 'late'].includes(d.status) && typeof d.date === 'string'
        )
        .map((d) => ({ date: d.date as string, status: d.status as 'present' | 'absent' | 'late' }))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 1500)
      return { ok: true, days, vacation: who.child.vacation }
    }
  )
}
