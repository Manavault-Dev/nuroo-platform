import admin from 'firebase-admin'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import {
  requireOrgMember,
  requireChildAccess,
  memberBranchScope,
} from '../../infrastructure/auth/rbac.js'
import { checkOrgCanAddChild } from '../payments/planLimits.js'
import type { ChildDetail } from '../../shared/types/domain.js'
import {
  fetchOrgChildren,
  pickStoredProfileName,
  resolveChildNameFromData,
  resolveChildName,
  fetchChildProgress,
  countCompletedTasks,
  createChildRecord,
  COLLECTIONS,
} from './children.service.js'
import { archiveChild } from './childArchive.service.js'
import { archiveStateOf, parentToRestore } from './childArchive.js'
import { todayInOrgTime } from '../payments/invoiceReport.js'
import { enrolledOn, loadChildGroups } from './childListExtras.js'

const orgIdParamsSchema = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string', description: 'Organization ID' } },
} as const

const orgIdChildIdParamsSchema = {
  type: 'object',
  required: ['orgId', 'childId'],
  properties: {
    orgId: { type: 'string', description: 'Organization ID' },
    childId: { type: 'string', description: 'Child ID' },
  },
} as const

const errorResponseSchema = {
  type: 'object',
  required: ['error'],
  properties: { error: { type: 'string' } },
  additionalProperties: true,
} as const

const createChildBodySchema = {
  type: 'object',
  required: ['firstName'],
  properties: {
    firstName: { type: 'string' },
    lastName: { type: 'string' },
    dateOfBirth: { type: 'string' },
    gender: { type: 'string', enum: ['male', 'female', 'other'] },
    diagnosis: { type: 'string' },
    primaryConcern: { type: 'string' },
    branchId: { type: ['string', 'null'] },
  },
  additionalProperties: true,
} as const

const createdChildSchema = {
  type: 'object',
  required: [
    'id',
    'name',
    'firstName',
    'lastName',
    'dateOfBirth',
    'gender',
    'diagnosis',
    'primaryConcern',
    'orgId',
    'branchId',
    'createdBy',
    'createdAt',
    'updatedAt',
  ],
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    firstName: { type: 'string' },
    lastName: { type: ['string', 'null'] },
    dateOfBirth: { type: ['string', 'null'] },
    gender: { type: ['string', 'null'] },
    diagnosis: { type: ['string', 'null'] },
    primaryConcern: { type: ['string', 'null'] },
    orgId: { type: 'string' },
    branchId: { type: ['string', 'null'] },
    createdBy: { type: 'string' },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
  additionalProperties: true,
} as const

export const childrenRecordsRoute: import('fastify').FastifyPluginAsync = async (fastify) => {
  fastify.post<{
    Params: { orgId: string }
    Body: {
      firstName: string
      lastName?: string
      dateOfBirth?: string
      gender?: 'male' | 'female' | 'other'
      diagnosis?: string
      primaryConcern?: string
      branchId?: string | null
    }
  }>(
    '/orgs/:orgId/children',
    {
      schema: {
        tags: ['Children'],
        summary: 'Create a new child record in an organization',
        params: orgIdParamsSchema,
        body: createChildBodySchema,
        response: {
          201: {
            type: 'object',
            required: ['ok', 'child'],
            properties: { ok: { type: 'boolean' }, child: createdChildSchema },
          },
          400: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const { orgId } = request.params
        const member = await requireOrgMember(request, reply, orgId)
        if (reply.sent) return

        if (member.role !== 'org_admin') {
          return reply.code(403).send({ error: 'Only org admins can add children' })
        }

        const limitCheck = await checkOrgCanAddChild(orgId)
        if (!limitCheck.ok) {
          return reply.code(403).send({ error: limitCheck.error, upgradeRequired: true })
        }

        const body = request.body as {
          firstName: string
          lastName?: string
          dateOfBirth?: string
          gender?: string
          diagnosis?: string
          primaryConcern?: string
          branchId?: string | null
        }

        if (!body.firstName?.trim()) {
          return reply.code(400).send({ error: 'firstName is required' })
        }

        const db = getFirestore()
        // A branch-scoped admin always creates the child under their own branch.
        const scope = memberBranchScope(member)
        const branchId = scope ?? body.branchId ?? null
        if (branchId) {
          const branchSnap = await db.doc(`organizations/${orgId}/branches/${branchId}`).get()
          if (!branchSnap.exists) return reply.code(404).send({ error: 'Branch not found' })
        }

        const { id, childData, now } = await createChildRecord(db, orgId, request.user!.uid, {
          ...body,
          branchId,
        })

        return reply.code(201).send({
          ok: true,
          child: { id, ...childData, createdAt: now.toDate(), updatedAt: now.toDate() },
        })
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Route handler failed')
        return reply.code(500).send({
          error: 'Failed to create child',
          details: error instanceof Error ? error.message : '',
        })
      }
    }
  )

  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/children',
    {
      schema: {
        tags: ['Children'],
        summary: "List an organization's children (the whole roster, for every staff member)",
        params: orgIdParamsSchema,
      },
    },
    async (request, reply) => {
      try {
        const { orgId } = request.params
        const member = await requireOrgMember(request, reply, orgId)
        const { uid } = request.user!
        const role = member.role

        fastify.log.info(`[CHILDREN] Fetching children for org=${orgId}, user=${uid}, role=${role}`)

        const db = getFirestore()
        const scope = memberBranchScope(member)
        const assignedChildrenSnap = await fetchOrgChildren(db, orgId, scope)
        const childIds = assignedChildrenSnap.docs.map((doc) => doc.id)

        fastify.log.info(`[CHILDREN] Found ${childIds.length} assigned children for user ${uid}`)

        if (childIds.length === 0) {
          return []
        }

        const groupsOf = await loadChildGroups(db, orgId, (err) =>
          fastify.log.warn({ err }, 'children list: groups not loaded')
        )

        const children = await Promise.all(
          childIds.map(async (childId) => {
            const linkDoc = assignedChildrenSnap.docs.find((d) => d.id === childId)
            const linkData = linkDoc?.data()
            const parentUserId = linkData?.parentUserId

            const [progressData, completedTasksCount, userSnap, childSnap] = await Promise.all([
              fetchChildProgress(db, childId),
              countCompletedTasks(db, childId),
              db.doc(`users/${childId}`).get(),
              db.doc(`${COLLECTIONS.CHILDREN}/${childId}`).get(),
            ])

            const userData = userSnap.exists ? userSnap.data() : null
            const childData = childSnap.exists ? childSnap.data() : null
            let childName =
              pickStoredProfileName(linkData) ||
              resolveChildNameFromData(childId, childData, userData)

            if (!childName || childName === childId) {
              childName = await resolveChildName(db, childId, parentUserId, linkData)
            }

            return {
              id: childId,
              name: childName,
              parentId: parentUserId ?? null,
              branchId: linkData?.branchId ?? null,
              age: childData?.age || childData?.childAge || userData?.age || userData?.childAge,
              speechStepId: progressData?.currentStepId,
              speechStepNumber: progressData?.currentStepNumber,
              lastActiveDate:
                childData?.lastActiveDate?.toDate() ||
                childData?.updatedAt?.toDate() ||
                userData?.updatedAt?.toDate?.(),
              completedTasksCount,
              groups: groupsOf.get(childId) ?? [],
              enrolledAt: enrolledOn(childData?.startDate, linkData?.createdAt),
            }
          })
        )

        return children
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Route handler failed')
        return reply.code(500).send({
          error: 'Failed to fetch children',
          details: error instanceof Error ? error.message : '',
        })
      }
    }
  )

  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId',
    {
      schema: {
        tags: ['Children'],
        summary: 'Get a single child by ID',
        params: orgIdChildIdParamsSchema,
        response: {
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const { orgId, childId } = request.params

        await requireOrgMember(request, reply, orgId)
        const resolvedChildId = await requireChildAccess(request, reply, orgId, childId)

        const db = getFirestore()

        const linkSnap = await db.doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${resolvedChildId}`).get()
        const linkData = linkSnap.exists ? linkSnap.data() : null
        // a child in the archive shows the parent it had
        const parentUserId =
          linkData?.parentUserId ??
          (linkData?.assigned === false ? (parentToRestore(linkData) ?? undefined) : undefined)

        const childRef = db.doc(`${COLLECTIONS.CHILDREN}/${resolvedChildId}`)
        const childSnap = await childRef.get()
        const childData = childSnap.exists ? childSnap.data() : null

        const userSnap = await db.doc(`users/${resolvedChildId}`).get()
        const userData = userSnap.exists ? userSnap.data() : null

        if (!childSnap.exists && !userSnap.exists) {
          return reply.code(404).send({ error: 'Child not found' })
        }

        const [childName, progressData, tasksSnapshot, completedTasksCount] = await Promise.all([
          resolveChildName(db, resolvedChildId, parentUserId, linkData),
          fetchChildProgress(db, resolvedChildId),
          db
            .collection(COLLECTIONS.CHILD_TASKS(resolvedChildId))
            .orderBy('updatedAt', 'desc')
            .limit(10)
            .get(),
          countCompletedTasks(db, resolvedChildId),
        ])

        const recentTasks = tasksSnapshot.docs.map((doc) => {
          const taskData = doc.data()
          return {
            id: doc.id,
            title: taskData.title || 'Untitled Task',
            status: taskData.status || 'pending',
            completedAt: taskData.completedAt?.toDate(),
          }
        })

        let parentInfo: import('../../shared/types/domain.js').ParentInfo | undefined
        if (parentUserId) {
          let orgParentData: admin.firestore.DocumentData | null = null
          try {
            const orgParentSnap = await db
              .doc(`${COLLECTIONS.ORG_PARENTS(orgId)}/${parentUserId}`)
              .get()
            orgParentData = orgParentSnap.exists ? (orgParentSnap.data() ?? null) : null
          } catch {
            /* ignore */
          }

          try {
            const parentAuthUser = await admin.auth().getUser(parentUserId)
            let linkedAt: Date | undefined
            if (linkData?.createdAt?.toDate) {
              linkedAt = linkData.createdAt.toDate()
            } else if (linkData?.assignedAt?.toDate) {
              linkedAt = linkData.assignedAt.toDate()
            } else {
              linkedAt =
                orgParentData?.joinedAt?.toDate?.() ||
                orgParentData?.createdAt?.toDate?.() ||
                undefined
            }
            parentInfo = {
              uid: parentUserId,
              displayName:
                orgParentData?.fullName ||
                parentAuthUser.displayName ||
                (childData?.parentName as string | undefined) ||
                (linkData?.parentName as string | undefined) ||
                undefined,
              email: parentAuthUser.email || undefined,
              linkedAt,
              phone: orgParentData?.phone || undefined,
              whatsapp: orgParentData?.whatsapp || undefined,
              address: orgParentData?.address || undefined,
              fullName: orgParentData?.fullName || undefined,
            }
          } catch {
            parentInfo = {
              uid: parentUserId,
              displayName: orgParentData?.fullName || undefined,
              phone: orgParentData?.phone || undefined,
              whatsapp: orgParentData?.whatsapp || undefined,
              address: orgParentData?.address || undefined,
              fullName: orgParentData?.fullName || undefined,
            }
          }
        }

        const detail: ChildDetail = {
          id: resolvedChildId,
          name: childName,
          age: childData?.age || userData?.age,
          organizationId: childData?.organizationId || orgId,
          speechStepId: progressData?.currentStepId,
          speechStepNumber: progressData?.currentStepNumber,
          lastActiveDate: childData?.lastActiveDate?.toDate() || userData?.updatedAt?.toDate?.(),
          completedTasksCount,
          recentTasks,
          parentInfo,
          archive: archiveStateOf(linkData ?? undefined),
        }

        return detail
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Route handler failed')
        return reply.code(500).send({
          error: 'Failed to fetch child details',
          details: error instanceof Error ? error.message : '',
        })
      }
    }
  )

  fastify.delete<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId',
    {
      schema: {
        tags: ['Children'],
        summary:
          'Take a child off the roster: it goes to the archive (reason "other", left today). ' +
          'Prefer POST …/archive, which records why and when.',
        params: orgIdChildIdParamsSchema,
        response: {
          200: {
            type: 'object',
            required: ['ok', 'childId', 'archived'],
            properties: {
              ok: { type: 'boolean' },
              childId: { type: 'string' },
              archived: { type: 'boolean' },
            },
          },
          403: errorResponseSchema,
          404: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const { orgId, childId } = request.params
        const member = await requireOrgMember(request, reply, orgId)
        if (member.role !== 'org_admin') {
          return reply.code(403).send({ error: 'Only organization admins can remove children' })
        }
        const { uid } = request.user!
        const db = getFirestore()

        const resolvedChildId = await requireChildAccess(request, reply, orgId, childId)

        const scope = memberBranchScope(member)
        if (scope) {
          const linkSnap = await db
            .doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${resolvedChildId}`)
            .get()
          if ((linkSnap.data()?.branchId ?? null) !== scope) {
            return reply.code(403).send({ error: 'Child belongs to a different branch' })
          }
        }

        // Nothing is deleted any more: the child goes to the archive and can come back.
        const result = await archiveChild(
          db,
          orgId,
          resolvedChildId,
          { reason: 'other', leftOn: todayInOrgTime(), note: null },
          uid
        )
        if (!result.ok) {
          return reply.code(404).send({ error: 'Child not found in this organization' })
        }
        return { ok: true, childId: resolvedChildId, archived: true }
      } catch (error: unknown) {
        fastify.log.error({ err: error }, 'Route handler failed')
        return reply.code(500).send({
          error: 'Failed to remove child',
          details: error instanceof Error ? error.message : '',
        })
      }
    }
  )
}
