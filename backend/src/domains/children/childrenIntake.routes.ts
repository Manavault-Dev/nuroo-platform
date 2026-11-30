import { z } from 'zod'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireParentOrgAccess } from '../content/orgContentParent.service.js'
import { diffIntake, INFO_SOURCES } from './intakeHistory.js'
import { isSpecialistAssignedToChild } from './childStaffAccess.js'

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Accepts a number from JSON. Treats null, undefined, NaN as "not provided"
 * (returns undefined). This way the field stays optional and doesn't fail
 * validation when the mobile app sends NaN→null for an empty numeric input.
 */
const safeOptionalInt = z.preprocess(
  (v) =>
    v === null || v === undefined || (typeof v === 'number' && isNaN(v))
      ? undefined
      : typeof v === 'string'
        ? v.trim() === ''
          ? undefined
          : parseInt(v, 10)
        : v,
  z.number().int().optional()
)

// ── Zod schema ─────────────────────────────────────────────────────────────────

const intakeSchema = z.object({
  // 1. General info
  childFullName: z.string().max(200).optional(),
  dateOfBirth: z.string().max(30).optional(),
  ageText: z.string().max(50).optional(),
  homeAddress: z.string().max(500).optional(),
  contactPhone: z.string().max(50).optional(),
  filledBy: z.enum(['mother', 'father', 'guardian', 'other']).optional(),
  filledByOther: z.string().max(100).optional(),

  // 2. Complaints
  mainConcerns: z.string().max(2000).optional(),
  firstNoticedAt: z.string().max(500).optional(),
  previousSpecialists: z.array(z.string()).optional(),
  previousSpecialistsOther: z.string().max(200).optional(),

  // 3. Pregnancy
  motherAgeAtPregnancy: safeOptionalInt,
  pregnancyNumber: z.string().max(50).optional(),
  pregnancyComplications: z.boolean().optional(),
  pregnancyFactors: z.array(z.string()).optional(),
  pregnancyFactorsOther: z.string().max(200).optional(),
  pregnancyHospitalizations: z.string().max(500).optional(),
  gestationWeeks: safeOptionalInt,

  // 4. Birth
  birthTypes: z.array(z.string()).optional(),
  birthComplications: z.boolean().optional(),
  birthFactors: z.array(z.string()).optional(),
  birthFactorsOther: z.string().max(200).optional(),
  weightAtBirth: z.string().max(20).optional(),
  heightAtBirth: z.string().max(20).optional(),
  apgarScore: z.string().max(20).optional(),
  criedImmediately: z.boolean().optional(),
  neededResuscitation: z.boolean().optional(),
  inIncubator: z.boolean().optional(),
  daysInHospital: safeOptionalInt,

  // 5a. Motor development
  heldHeadAt: z.string().max(20).optional(),
  rolledOverAt: z.string().max(20).optional(),
  satAt: z.string().max(20).optional(),
  crawledAt: z.string().max(20).optional(),
  stoodAt: z.string().max(20).optional(),
  walkedAt: z.string().max(20).optional(),
  toneIssues: z.boolean().optional(),
  neurologistBefore3: z.boolean().optional(),

  // 5b. Speech development
  cooingAt: z.string().max(20).optional(),
  babblingAt: z.string().max(20).optional(),
  firstWordsAt: z.string().max(20).optional(),
  phraseSpeechAt: z.string().max(20).optional(),
  speechRegression: z.boolean().optional(),
  understandsSpeech: z.enum(['well', 'partially', 'poorly']).optional(),
  usesGestures: z.boolean().optional(),
  hasEcholalia: z.boolean().optional(),
  speechFeatures: z.array(z.string()).optional(),

  // 5c. Social development
  eyeContact: z.enum(['yes', 'rarely', 'no']).optional(),
  respondsToName: z.enum(['yes', 'sometimes', 'no']).optional(),
  likedCommunication: z.boolean().optional(),
  playedRoleGames: z.boolean().optional(),
  behaviorFeatures: z.array(z.string()).optional(),
  behaviorFeaturesOther: z.string().max(200).optional(),

  // 6. Health
  healthConditions: z.array(z.string()).optional(),
  healthConditionsOther: z.string().max(200).optional(),
  hospitalizations: z.string().max(500).optional(),
  longTermMedications: z.string().max(500).optional(),

  // 7. Nutrition & sleep
  breastfed: z.boolean().optional(),
  breastfedUntil: z.string().max(50).optional(),
  feedingDifficulties: z.boolean().optional(),
  selectiveEating: z.boolean().optional(),
  sleepDisorders: z.boolean().optional(),
  sleepDisordersDescription: z.string().max(500).optional(),

  // 8. Family history
  familyConditions: z.array(z.string()).optional(),
  familyConditionsOther: z.string().max(200).optional(),
  familyConditionsWho: z.string().max(500).optional(),

  // 9. Institutions
  attendedInstitutions: z.array(z.string()).optional(),
  adaptationDescription: z.string().max(500).optional(),
  groupDifficulties: z.string().max(500).optional(),

  // 10. Self-care
  selfCareSkills: z.array(z.string()).optional(),

  // 11. Additional
  additionalInfo: z.string().max(2000).optional(),

  // Who wrote it down, when someone other than the parent filled it in.
  infoSource: z.enum(INFO_SOURCES).optional(),
  sourceNote: z.string().max(300).optional(),

  // Set to true only when the parent explicitly submits the completed form.
  // Intermediate "next step" saves must NOT set this.
  submitted: z.boolean().optional(),
})

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Resolve which child document to use for intake.
 *
 * Parents pass their own UID as childId. The backend resolves this to the
 * actual child document ID via `parentUserId` field in the org children
 * collection.  Org members (specialists / admins) pass the real childId.
 *
 * Returns null if the caller has no access to this org/child.
 */
async function resolveIntakeAccess(
  db: FirebaseFirestore.Firestore,
  uid: string,
  orgId: string,
  childId: string
): Promise<{
  resolvedChildId: string
  isParent: boolean
  staffRole?: 'org_admin' | 'specialist'
} | null> {
  // ── Try org member first (specialist / admin) ──────────────────────────────
  const memberSnap = await db.doc(`organizations/${orgId}/members/${uid}`).get()
  if (memberSnap.exists && memberSnap.data()?.status === 'active') {
    const rawRole = memberSnap.data()?.role
    const staffRole = rawRole === 'org_admin' || rawRole === 'admin' ? 'org_admin' : 'specialist'
    // Org member: resolve childId directly or via parentUserId fallback
    const directSnap = await db.doc(`organizations/${orgId}/children/${childId}`).get()
    if (directSnap.exists) {
      return { resolvedChildId: childId, isParent: false, staffRole }
    }
    // Fallback: childId is actually a parentUserId
    const byParent = await db
      .collection(`organizations/${orgId}/children`)
      .where('parentUserId', '==', childId)
      .limit(1)
      .get()
    if (!byParent.empty) {
      return { resolvedChildId: byParent.docs[0].id, isParent: false, staffRole }
    }
    return null
  }

  // ── Try parent access ──────────────────────────────────────────────────────
  const parentAccess = await requireParentOrgAccess(db, uid, orgId)
  if (!parentAccess) return null

  // Parent's childId is either their own uid or the actual child doc id
  // First try the direct lookup
  const directSnap = await db.doc(`organizations/${orgId}/children/${childId}`).get()
  if (directSnap.exists && directSnap.data()?.parentUserId === uid) {
    return { resolvedChildId: childId, isParent: true }
  }

  // childId is the parent's uid — resolve via parentUserId
  const byParent = await db
    .collection(`organizations/${orgId}/children`)
    .where('parentUserId', '==', uid)
    .limit(1)
    .get()
  if (!byParent.empty) {
    return { resolvedChildId: byParent.docs[0].id, isParent: true }
  }

  // No child doc yet — parent is linked to org but child not assigned yet
  // Allow access using uid as a virtual child ID so parent can still fill form
  if (parentAccess) {
    return { resolvedChildId: uid, isParent: true }
  }

  return null
}

// ── Fastify schemas ────────────────────────────────────────────────────────────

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

const intakeBodySchema = {
  type: 'object',
  properties: {
    childFullName: { type: 'string' },
    dateOfBirth: { type: 'string' },
    ageText: { type: 'string' },
    homeAddress: { type: 'string' },
    contactPhone: { type: 'string' },
    filledBy: { type: 'string', enum: ['mother', 'father', 'guardian', 'other'] },
    filledByOther: { type: 'string' },
    mainConcerns: { type: 'string' },
    firstNoticedAt: { type: 'string' },
    previousSpecialists: { type: 'array', items: { type: 'string' } },
    previousSpecialistsOther: { type: 'string' },
    motherAgeAtPregnancy: { type: 'integer' },
    pregnancyNumber: { type: 'string' },
    pregnancyComplications: { type: 'boolean' },
    pregnancyFactors: { type: 'array', items: { type: 'string' } },
    pregnancyFactorsOther: { type: 'string' },
    pregnancyHospitalizations: { type: 'string' },
    gestationWeeks: { type: 'integer' },
    birthTypes: { type: 'array', items: { type: 'string' } },
    birthComplications: { type: 'boolean' },
    birthFactors: { type: 'array', items: { type: 'string' } },
    birthFactorsOther: { type: 'string' },
    weightAtBirth: { type: 'string' },
    heightAtBirth: { type: 'string' },
    apgarScore: { type: 'string' },
    criedImmediately: { type: 'boolean' },
    neededResuscitation: { type: 'boolean' },
    inIncubator: { type: 'boolean' },
    daysInHospital: { type: 'integer' },
    heldHeadAt: { type: 'string' },
    rolledOverAt: { type: 'string' },
    satAt: { type: 'string' },
    crawledAt: { type: 'string' },
    stoodAt: { type: 'string' },
    walkedAt: { type: 'string' },
    toneIssues: { type: 'boolean' },
    neurologistBefore3: { type: 'boolean' },
    cooingAt: { type: 'string' },
    babblingAt: { type: 'string' },
    firstWordsAt: { type: 'string' },
    phraseSpeechAt: { type: 'string' },
    speechRegression: { type: 'boolean' },
    understandsSpeech: { type: 'string', enum: ['well', 'partially', 'poorly'] },
    usesGestures: { type: 'boolean' },
    hasEcholalia: { type: 'boolean' },
    speechFeatures: { type: 'array', items: { type: 'string' } },
    eyeContact: { type: 'string', enum: ['yes', 'rarely', 'no'] },
    respondsToName: { type: 'string', enum: ['yes', 'sometimes', 'no'] },
    likedCommunication: { type: 'boolean' },
    playedRoleGames: { type: 'boolean' },
    behaviorFeatures: { type: 'array', items: { type: 'string' } },
    behaviorFeaturesOther: { type: 'string' },
    healthConditions: { type: 'array', items: { type: 'string' } },
    healthConditionsOther: { type: 'string' },
    hospitalizations: { type: 'string' },
    longTermMedications: { type: 'string' },
    breastfed: { type: 'boolean' },
    breastfedUntil: { type: 'string' },
    feedingDifficulties: { type: 'boolean' },
    selectiveEating: { type: 'boolean' },
    sleepDisorders: { type: 'boolean' },
    sleepDisordersDescription: { type: 'string' },
    familyConditions: { type: 'array', items: { type: 'string' } },
    familyConditionsOther: { type: 'string' },
    familyConditionsWho: { type: 'string' },
    attendedInstitutions: { type: 'array', items: { type: 'string' } },
    adaptationDescription: { type: 'string' },
    groupDifficulties: { type: 'string' },
    selfCareSkills: { type: 'array', items: { type: 'string' } },
    additionalInfo: { type: 'string' },
    infoSource: { type: 'string', enum: [...INFO_SOURCES] },
    sourceNote: { type: 'string' },
    submitted: { type: 'boolean' },
  },
  additionalProperties: true,
} as const

const intakeDataSchema = {
  type: 'object',
  properties: {
    ...intakeBodySchema.properties,
    filledAt: { type: ['string', 'null'] },
    updatedAt: { type: ['string', 'null'] },
    filledByParentUid: { type: 'string' },
    completedByStaffUid: { type: 'string' },
    lastEditedBy: { type: 'string' },
    lastEditedByRole: { type: 'string' },
    lastEditedAt: { type: ['string', 'null'] },
  },
  additionalProperties: true,
} as const

// ── Route ──────────────────────────────────────────────────────────────────────

export const childrenIntakeRoute: import('fastify').FastifyPluginAsync = async (fastify) => {
  /**
   * GET /orgs/:orgId/children/:childId/intake
   * Readable by: org members (specialist/admin) + parent linked to this org
   */
  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/intake',
    {
      schema: {
        tags: ['Children'],
        summary: "Get a child's intake form",
        params: orgIdChildIdParamsSchema,
        response: {
          200: {
            type: 'object',
            required: ['ok', 'intake'],
            properties: {
              ok: { type: 'boolean' },
              intake: { anyOf: [{ type: 'null' }, intakeDataSchema] },
            },
          },
          401: errorResponseSchema,
          403: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
        const { orgId, childId } = request.params
        const db = getFirestore()

        const access = await resolveIntakeAccess(db, request.user.uid, orgId, childId)
        if (!access) {
          return reply.code(403).send({ error: 'No access to this child intake' })
        }

        const snap = await db
          .doc(`organizations/${orgId}/children/${access.resolvedChildId}/intake/main`)
          .get()

        if (!snap.exists) return { ok: true, intake: null }

        const data = snap.data()!
        return {
          ok: true,
          intake: {
            ...data,
            filledAt: data.filledAt?.toDate?.()?.toISOString?.() ?? data.filledAt ?? null,
            updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? data.updatedAt ?? null,
            lastEditedAt:
              data.lastEditedAt?.toDate?.()?.toISOString?.() ?? data.lastEditedAt ?? null,
          },
        }
      } catch (err: unknown) {
        fastify.log.error({ err }, 'Failed to get intake form')
        return reply.code(500).send({ error: 'Failed to get intake form' })
      }
    }
  )

  /**
   * PUT /orgs/:orgId/children/:childId/intake
   * Writable by: parent linked to this org + org members (specialist/admin)
   */
  fastify.put<{
    Params: { orgId: string; childId: string }
    Body: z.infer<typeof intakeSchema>
  }>(
    '/orgs/:orgId/children/:childId/intake',
    {
      schema: {
        tags: ['Children'],
        summary: "Save a child's intake form",
        params: orgIdChildIdParamsSchema,
        body: intakeBodySchema,
        response: {
          200: {
            type: 'object',
            required: ['ok', 'updatedAt', 'isNew'],
            properties: {
              ok: { type: 'boolean' },
              updatedAt: { type: 'string' },
              isNew: { type: 'boolean' },
            },
          },
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
        const { orgId, childId } = request.params
        const db = getFirestore()

        const access = await resolveIntakeAccess(db, request.user.uid, orgId, childId)
        if (!access) {
          return reply.code(403).send({ error: 'No access to this child intake' })
        }

        const parse = intakeSchema.safeParse(request.body)
        if (!parse.success) {
          fastify.log.warn(
            { orgId, childId, issues: parse.error.errors },
            '[intake] validation failed'
          )
          return reply.code(400).send({ error: 'Invalid intake data', details: parse.error.errors })
        }

        // A specialist changes only their own children; an administrator any child of the organization.
        if (!access.isParent && access.staffRole === 'specialist') {
          const mine = await isSpecialistAssignedToChild(
            db,
            request.user.uid,
            orgId,
            access.resolvedChildId
          )
          if (!mine) {
            return reply.code(403).send({ error: 'Child is not assigned to you' })
          }
        }

        const now = new Date()
        const ref = db.doc(`organizations/${orgId}/children/${access.resolvedChildId}/intake/main`)
        const snap = await ref.get()
        const isNew = !snap.exists
        const before = snap.data()

        // Strip the `submitted` flag — it's a signal, not a stored field
        const { submitted, ...formData } = parse.data
        const byRole = access.isParent ? 'parent' : (access.staffRole ?? 'specialist')

        await ref.set(
          {
            ...formData,
            updatedAt: now,
            lastEditedBy: request.user.uid,
            lastEditedByRole: byRole,
            lastEditedAt: now,
            // Only set filledAt when the form is explicitly submitted as complete.
            // Intermediate "Next step" saves must NOT mark the form as filled.
            ...(submitted && access.isParent
              ? { filledAt: now, filledByParentUid: request.user.uid }
              : {}),
            // A specialist who completes it from what the parent told them: marked filled,
            // without taking the place of a parent who had filled it in themselves.
            ...(submitted && !access.isParent
              ? { filledAt: before?.filledAt ?? now, completedByStaffUid: request.user.uid }
              : {}),
          },
          { merge: true }
        )

        // Every change a specialist or administrator makes is kept: who, what, from what to what,
        // and where the information came from. (A parent's own step-by-step saves are not logged.)
        const changes = diffIntake(before, formData)
        if (!access.isParent && (Object.keys(changes).length > 0 || submitted)) {
          await ref
            .collection('history')
            .add({
              at: now,
              byUid: request.user.uid,
              byRole,
              changes,
              infoSource: parse.data.infoSource ?? null,
              sourceNote: parse.data.sourceNote ?? null,
              completed: submitted === true,
            })
            .catch((err: unknown) => {
              // the answers are saved; a failed log must not undo them, but it must be seen
              fastify.log.error({ err, orgId }, '[intake] could not write the change history')
            })
        }

        fastify.log.info(
          { orgId, resolvedChildId: access.resolvedChildId, isParent: access.isParent, isNew },
          '[intake] form saved'
        )

        return { ok: true, updatedAt: now.toISOString(), isNew }
      } catch (err: unknown) {
        fastify.log.error({ err }, 'Failed to save intake form')
        return reply.code(500).send({ error: 'Failed to save intake form' })
      }
    }
  )

  /**
   * GET /orgs/:orgId/children/:childId/intake/history
   * Who changed which answers, newest first. For the organization's staff only.
   */
  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/intake/history',
    {
      schema: {
        tags: ['Children'],
        summary: "The history of changes to a child's intake form (organization staff)",
        params: orgIdChildIdParamsSchema,
        response: { 401: errorResponseSchema, 403: errorResponseSchema, 500: errorResponseSchema },
      },
    },
    async (request, reply) => {
      try {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
        const { orgId, childId } = request.params
        const db = getFirestore()

        const access = await resolveIntakeAccess(db, request.user.uid, orgId, childId)
        if (!access || access.isParent) {
          return reply.code(403).send({ error: 'No access to this child intake history' })
        }

        const snap = await db
          .collection(
            `organizations/${orgId}/children/${access.resolvedChildId}/intake/main/history`
          )
          .orderBy('at', 'desc')
          .limit(50)
          .get()

        const uids = [
          ...new Set(snap.docs.map((d) => String(d.data().byUid ?? '')).filter(Boolean)),
        ]
        const names = new Map<string, string>()
        await Promise.all(
          uids.map(async (uid) => {
            const u = (await db.doc(`users/${uid}`).get()).data()
            names.set(uid, String(u?.name || u?.fullName || u?.displayName || ''))
          })
        )

        return {
          ok: true,
          entries: snap.docs.map((d) => {
            const data = d.data()
            return {
              id: d.id,
              at: data.at?.toDate?.()?.toISOString?.() ?? data.at ?? null,
              byUid: data.byUid ?? null,
              byName: names.get(String(data.byUid ?? '')) ?? '',
              byRole: data.byRole ?? null,
              changes: data.changes ?? {},
              infoSource: data.infoSource ?? null,
              sourceNote: data.sourceNote ?? null,
              completed: data.completed === true,
            }
          }),
        }
      } catch (err: unknown) {
        fastify.log.error({ err }, 'Failed to get intake history')
        return reply.code(500).send({ error: 'Failed to get intake history' })
      }
    }
  )
}
