import type { FastifyBaseLogger, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'
import admin from 'firebase-admin'
import { z } from 'zod'

import { requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { dispatchToMany } from '../../modules/notifications/index.js'
import { connectParentToOrg, createChildRecord } from '../children/children.service.js'
import { isStaffArchived } from '../children/childArchive.js'
import { checkOrgCanAddChild } from '../payments/planLimits.js'
import {
  buildJoinLinkUrl,
  decideJoin,
  fullChildName,
  generateJoinCode,
  isPlausibleChildDob,
  namesCompatible,
  normalizeDob,
  normalizeJoinCode,
  type JoinRequestReason,
  type RosterChild,
} from './orgJoinLink.service.js'

/**
 * One link per organization that a specialist posts in the parents' WhatsApp group.
 *
 *   public   GET  /join-links/:code                       who is inviting (name + logo)
 *   parent   POST /join-links/:code/join                  child name + date of birth → connected or waiting
 *   staff    GET|POST|PATCH /orgs/:orgId/parent-join-link  show / create / switch on-off and "confirm by hand"
 *   staff    POST  /orgs/:orgId/parent-join-link/rotate    new link, the old one stops working
 *   staff    GET   /orgs/:orgId/join-requests              parents waiting for a decision
 *   staff    POST  /orgs/:orgId/join-requests/:id/approve|reject
 *
 * Data: `orgJoinLinks/{code}` (lookup), `organizations/{orgId}.parentJoinCode` (the
 * active code), `organizations/{orgId}/joinRequests/{id}` (history + the inbox).
 */

const RATE_PUBLIC = { max: 30, timeWindow: '1 minute' }
const RATE_JOIN = { max: 10, timeWindow: '1 minute' }
const RATE_STAFF = { max: 60, timeWindow: '1 minute' }

type Db = admin.firestore.Firestore

const errorSchema = {
  type: 'object',
  required: ['error'],
  properties: { error: { type: 'string' } },
  additionalProperties: true,
} as const

const joinBodySchema = z.object({
  childFirstName: z.string().trim().min(1).max(80),
  childLastName: z.string().trim().max(80).optional(),
  dateOfBirth: z.string().trim().max(20),
  parentName: z.string().trim().max(120).optional(),
})

const patchBodySchema = z.object({
  enabled: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
})

const approveBodySchema = z.object({
  /** An existing child to link the parent to; null/absent creates a new child record. */
  childId: z.string().min(1).nullable().optional(),
})

const requestsPath = (orgId: string) => `organizations/${orgId}/joinRequests`

// ── Reads ────────────────────────────────────────────────────────────────────

interface JoinLink {
  code: string
  orgId: string
  enabled: boolean
  requireApproval: boolean
}

async function loadLink(db: Db, rawCode: string): Promise<JoinLink | null> {
  const code = normalizeJoinCode(rawCode)
  const snap = await db.doc(`orgJoinLinks/${code}`).get()
  if (!snap.exists) return null
  const d = snap.data()!
  if (typeof d.orgId !== 'string') return null
  return {
    code,
    orgId: d.orgId,
    enabled: d.enabled !== false,
    requireApproval: !!d.requireApproval,
  }
}

async function loadActiveOrg(db: Db, orgId: string) {
  const snap = await db.doc(`organizations/${orgId}`).get()
  if (!snap.exists || snap.data()?.isActive === false) return null
  return snap.data()!
}

function childDisplayName(data: admin.firestore.DocumentData | undefined): string {
  return String(data?.name ?? data?.childName ?? '')
}

/** A parent still counts as connected until the organization disconnects them. */
const isConnected = (data: admin.firestore.DocumentData | undefined) =>
  !!data?.parentUserId && data.assigned !== false

/**
 * The organization's children whose name could be this one, with their date of
 * birth (kept on the global child record). Only name-compatible children are
 * read in full, so a big roster stays cheap.
 */
async function loadRoster(db: Db, orgId: string, name: string): Promise<RosterChild[]> {
  const snap = await db.collection(`organizations/${orgId}/children`).get()
  // A child the centre put in the archive is not matched: only an administrator brings it back.
  const compatible = snap.docs.filter(
    (d) => !isStaffArchived(d.data()) && namesCompatible(childDisplayName(d.data()), name)
  )
  const globals = await Promise.all(compatible.map((d) => db.doc(`children/${d.id}`).get()))
  return compatible.map((d, i) => ({
    id: d.id,
    name: childDisplayName(d.data()),
    dateOfBirth: normalizeDob(globals[i].data()?.dateOfBirth),
    connected: isConnected(d.data()),
  }))
}

function toIso(value: unknown): string | null {
  const date = (value as { toDate?: () => Date } | undefined)?.toDate?.()
  return date ? date.toISOString() : null
}

// ── Writes ───────────────────────────────────────────────────────────────────

/** Connects a parent to an existing child unless somebody else got there first. */
async function claimChild(
  db: Db,
  orgId: string,
  childId: string,
  parentUid: string,
  fillDateOfBirth: string | null
): Promise<boolean> {
  const ref = db.doc(`organizations/${orgId}/children/${childId}`)
  const claimed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const data = snap.data()
    if (!snap.exists || isStaffArchived(data)) return false
    if (isConnected(data) && data?.parentUserId !== parentUid) return false
    tx.update(ref, {
      parentUserId: parentUid,
      assigned: true,
      assignedAt: admin.firestore.Timestamp.now(),
    })
    return true
  })
  if (claimed && fillDateOfBirth) {
    const childRef = db.doc(`children/${childId}`)
    const childSnap = await childRef.get()
    if (childSnap.exists && !childSnap.data()?.dateOfBirth) {
      await childRef.update({
        dateOfBirth: fillDateOfBirth,
        updatedAt: admin.firestore.Timestamp.now(),
      })
    }
  }
  return claimed
}

async function createChildForParent(
  db: Db,
  orgId: string,
  parentUid: string,
  input: { firstName: string; lastName?: string; dateOfBirth: string }
): Promise<string> {
  const { id } = await createChildRecord(db, orgId, parentUid, input)
  await db.doc(`organizations/${orgId}/children/${id}`).update({
    parentUserId: parentUid,
    assignedAt: admin.firestore.Timestamp.now(),
  })
  return id
}

async function saveRequest(db: Db, orgId: string, data: Record<string, unknown>): Promise<string> {
  const ref = db.collection(requestsPath(orgId)).doc()
  await ref.set({ ...data, orgId, createdAt: admin.firestore.Timestamp.now() })
  return ref.id
}

async function activeMemberIds(db: Db, orgId: string): Promise<string[]> {
  const members = await db.collection(`organizations/${orgId}/members`).get()
  return members.docs.filter((m) => m.data().status === 'active').map((m) => m.id)
}

/** The notification only says that something is waiting — no names, no details. */
async function notifySafely(
  log: FastifyBaseLogger,
  targets: string[],
  payload: Parameters<typeof dispatchToMany>[1]
): Promise<void> {
  try {
    await dispatchToMany(targets, payload)
  } catch (err) {
    log.error({ err }, 'Failed to send a parent-join notification')
  }
}

function generateUniqueCode(db: Db): Promise<string> {
  const attempt = async (triesLeft: number): Promise<string> => {
    const code = generateJoinCode()
    const taken = (await db.doc(`orgJoinLinks/${code}`).get()).exists
    if (!taken) return code
    if (triesLeft <= 0) throw new Error('Could not generate a unique join code')
    return attempt(triesLeft - 1)
  }
  return attempt(4)
}

async function createLink(db: Db, orgId: string, uid: string, requireApproval: boolean) {
  const code = await generateUniqueCode(db)
  await db.doc(`orgJoinLinks/${code}`).set({
    orgId,
    enabled: true,
    requireApproval,
    createdBy: uid,
    createdAt: admin.firestore.Timestamp.now(),
  })
  await db.doc(`organizations/${orgId}`).update({ parentJoinCode: code })
  return code
}

// ── Routes ───────────────────────────────────────────────────────────────────

export const orgJoinLinkRoute: FastifyPluginAsync = async (fastify) => {
  /** Active member of the organization, or null after the 4xx reply was sent. */
  async function memberOnly(request: FastifyRequest, reply: FastifyReply, orgId: string) {
    const member = await requireOrgMember(request, reply, orgId)
    return reply.sent ? null : member
  }
  async function adminOnly(request: FastifyRequest, reply: FastifyReply, orgId: string) {
    const member = await memberOnly(request, reply, orgId)
    if (!member) return null
    if (member.role !== 'org_admin') {
      reply.code(403).send({ error: 'Only organization admins can change the join link' })
      return null
    }
    return member
  }

  async function linkView(db: Db, orgId: string) {
    const orgSnap = await db.doc(`organizations/${orgId}`).get()
    const code = orgSnap.data()?.parentJoinCode as string | undefined
    const pending = await db.collection(requestsPath(orgId)).where('status', '==', 'pending').get()
    const link = code ? await loadLink(db, code) : null
    return {
      link: link
        ? {
            code: link.code,
            url: buildJoinLinkUrl(link.code),
            enabled: link.enabled,
            requireApproval: link.requireApproval,
          }
        : null,
      pendingCount: pending.size,
    }
  }

  // ── Public: who is inviting ────────────────────────────────────────────────
  fastify.get<{ Params: { code: string } }>(
    '/join-links/:code',
    {
      config: { rateLimit: RATE_PUBLIC },
      schema: {
        tags: ['Invitations'],
        summary: 'Public: the organization behind a parent join link (name and logo only)',
        params: {
          type: 'object',
          required: ['code'],
          properties: { code: { type: 'string', minLength: 1, maxLength: 20 } },
        },
        response: { 404: errorSchema },
      },
    },
    async (request, reply) => {
      const db = getFirestore()
      const link = await loadLink(db, request.params.code)
      // One answer for unknown, switched-off and replaced links.
      const notFound = () => reply.code(404).send({ error: 'Invalid or expired link' })
      if (!link || !link.enabled) return notFound()
      const org = await loadActiveOrg(db, link.orgId)
      if (!org) return notFound()
      return {
        ok: true,
        orgName: String(org.name ?? ''),
        logoUrl: (org.logoUrl as string | undefined) ?? org.branding?.logo ?? null,
      }
    }
  )

  // ── Parent: join through the link ──────────────────────────────────────────
  fastify.post<{ Params: { code: string }; Body: z.infer<typeof joinBodySchema> }>(
    '/join-links/:code/join',
    {
      config: { rateLimit: RATE_JOIN },
      schema: {
        tags: ['Invitations'],
        summary:
          "Parent joins an organization through its group link by giving the child's name and date of birth",
        params: {
          type: 'object',
          required: ['code'],
          properties: { code: { type: 'string', minLength: 1, maxLength: 20 } },
        },
        response: { 400: errorSchema, 401: errorSchema, 404: errorSchema, 500: errorSchema },
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })

      const parsed = joinBodySchema.safeParse(request.body)
      const dateOfBirth = parsed.success ? normalizeDob(parsed.data.dateOfBirth) : null
      if (!parsed.success || !dateOfBirth || !isPlausibleChildDob(dateOfBirth)) {
        return reply.code(400).send({ error: 'Child name and a valid date of birth are required' })
      }
      const input = {
        firstName: parsed.data.childFirstName,
        lastName: parsed.data.childLastName || undefined,
        dateOfBirth,
      }
      const parentUid = request.user.uid

      try {
        const db = getFirestore()
        const link = await loadLink(db, request.params.code)
        const org = link?.enabled ? await loadActiveOrg(db, link.orgId) : null
        if (!link || !org) return reply.code(404).send({ error: 'Invalid or expired link' })
        const orgId = link.orgId
        const orgName = String(org.name ?? '')

        // Pressing the button twice, or opening the link again, must not pile up requests.
        // Only for the same child: a brother or sister gets a request of their own.
        const mine = await db
          .collection(requestsPath(orgId))
          .where('parentUid', '==', parentUid)
          .get()
        const sameChild = (d: { data(): Record<string, unknown> }) =>
          d.data().dateOfBirth === dateOfBirth &&
          namesCompatible(String(d.data().childName ?? ''), fullChildName(input))
        const open = mine.docs.find((d) => d.data().status === 'pending' && sameChild(d))
        if (open) return { ok: true, status: 'pending', orgId, orgName }
        const done = mine.docs.find((d) => d.data().status === 'approved' && sameChild(d))
        if (done) {
          return {
            ok: true,
            status: 'connected',
            orgId,
            orgName,
            childId: done.data().resultChildId ?? null,
          }
        }

        const roster = await loadRoster(db, orgId, fullChildName(input))
        let decision = decideJoin(roster, input, link.requireApproval)

        // A new child needs room in the plan; if there is none, a person decides instead
        // of the parent seeing a billing error that is not theirs to fix.
        if (decision.action === 'create' && !(await checkOrgCanAddChild(orgId)).ok) {
          decision = { action: 'request', reason: 'limit_reached', suggestedChildId: null }
        }
        if (decision.action === 'link') {
          const claimed = await claimChild(
            db,
            orgId,
            decision.childId,
            parentUid,
            decision.fillDateOfBirth ? dateOfBirth : null
          )
          if (!claimed) {
            decision = { action: 'request', reason: 'already_connected', suggestedChildId: null }
          }
        }

        const requestBase = {
          parentUid,
          parentName: parsed.data.parentName ?? '',
          parentEmail: request.user.email ?? '',
          childName: fullChildName(input),
          childFirstName: input.firstName,
          childLastName: input.lastName ?? null,
          dateOfBirth,
        }

        if (decision.action === 'request') {
          await saveRequest(db, orgId, {
            ...requestBase,
            status: 'pending',
            reason: decision.reason satisfies JoinRequestReason,
            suggestedChildId: decision.suggestedChildId,
          })
          const staff = await activeMemberIds(db, orgId)
          await notifySafely(request.log, staff, {
            orgId,
            role: 'specialist',
            type: 'join_request',
            category: 'organizationUpdates',
            title: 'Nuroo',
            body: 'Родитель хочет подключиться к организации. Откройте заявки, чтобы подтвердить.',
            metadata: { orgId, deepLink: `/b2b/invites?orgId=${orgId}` },
            channel: 'both',
            dedupKey: `join_request:${orgId}:${parentUid}`,
          })
          return { ok: true, status: 'pending', orgId, orgName }
        }

        const childId =
          decision.action === 'link'
            ? decision.childId
            : await createChildForParent(db, orgId, parentUid, input)
        await connectParentToOrg(db, { orgId, parentUid, source: 'group_link' })
        await saveRequest(db, orgId, {
          ...requestBase,
          status: 'approved',
          autoApproved: true,
          reason: decision.action === 'link' ? 'matched_existing_child' : 'new_child',
          resultChildId: childId,
          decidedAt: admin.firestore.Timestamp.now(),
        })
        return { ok: true, status: 'connected', orgId, orgName, childId }
      } catch (error: unknown) {
        request.log.error({ err: error }, 'Failed to join through a parent join link')
        return reply.code(500).send({ error: 'Failed to join' })
      }
    }
  )

  // ── Staff: the link itself ─────────────────────────────────────────────────
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/parent-join-link',
    {
      config: { rateLimit: RATE_STAFF },
      schema: {
        tags: ['Invitations'],
        summary: 'Current parent join link and the number of requests waiting',
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      if (!(await memberOnly(request, reply, orgId))) return
      return linkView(getFirestore(), orgId)
    }
  )

  fastify.post<{ Params: { orgId: string } }>(
    '/orgs/:orgId/parent-join-link',
    {
      config: { rateLimit: RATE_STAFF },
      schema: {
        tags: ['Invitations'],
        summary: 'Create the parent join link (returns the existing one if there is already one)',
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await memberOnly(request, reply, orgId)
      if (!member) return
      const db = getFirestore()
      const view = await linkView(db, orgId)
      if (!view.link) await createLink(db, orgId, member.uid, false)
      return linkView(db, orgId)
    }
  )

  fastify.post<{ Params: { orgId: string } }>(
    '/orgs/:orgId/parent-join-link/rotate',
    {
      config: { rateLimit: RATE_STAFF },
      schema: {
        tags: ['Invitations'],
        summary: 'Replace the join link; the old one stops working',
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await adminOnly(request, reply, orgId)
      if (!member) return
      const db = getFirestore()
      const current = await linkView(db, orgId)
      if (current.link) {
        await db.doc(`orgJoinLinks/${current.link.code}`).update({
          enabled: false,
          rotatedAt: admin.firestore.Timestamp.now(),
        })
      }
      await createLink(db, orgId, member.uid, current.link?.requireApproval ?? false)
      return linkView(db, orgId)
    }
  )

  fastify.patch<{ Params: { orgId: string }; Body: z.infer<typeof patchBodySchema> }>(
    '/orgs/:orgId/parent-join-link',
    {
      config: { rateLimit: RATE_STAFF },
      schema: {
        tags: ['Invitations'],
        summary: 'Switch the join link on/off or require manual confirmation',
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      if (!(await adminOnly(request, reply, orgId))) return
      const parsed = patchBodySchema.safeParse(request.body)
      if (!parsed.success) return reply.code(400).send({ error: 'Invalid settings' })

      const db = getFirestore()
      const view = await linkView(db, orgId)
      if (!view.link) return reply.code(404).send({ error: 'There is no join link yet' })
      const changes: Record<string, boolean> = {}
      if (parsed.data.enabled !== undefined) changes.enabled = parsed.data.enabled
      if (parsed.data.requireApproval !== undefined)
        changes.requireApproval = parsed.data.requireApproval
      if (Object.keys(changes).length > 0)
        await db.doc(`orgJoinLinks/${view.link.code}`).update(changes)
      return linkView(db, orgId)
    }
  )

  // ── Staff: the inbox ───────────────────────────────────────────────────────
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/join-requests',
    {
      config: { rateLimit: RATE_STAFF },
      schema: { tags: ['Invitations'], summary: 'Parents waiting for a decision' },
    },
    async (request, reply) => {
      const { orgId } = request.params
      if (!(await memberOnly(request, reply, orgId))) return
      const db = getFirestore()
      const snap = await db.collection(requestsPath(orgId)).where('status', '==', 'pending').get()

      const requests = await Promise.all(
        snap.docs.map(async (d) => {
          const data = d.data()
          let suggestedChild: { id: string; name: string } | null = null
          if (data.suggestedChildId) {
            const child = await db
              .doc(`organizations/${orgId}/children/${data.suggestedChildId}`)
              .get()
            if (child.exists && !isConnected(child.data())) {
              suggestedChild = { id: child.id, name: childDisplayName(child.data()) }
            }
          }
          return {
            id: d.id,
            parentName: String(data.parentName ?? ''),
            parentEmail: String(data.parentEmail ?? ''),
            childName: String(data.childName ?? ''),
            dateOfBirth: String(data.dateOfBirth ?? ''),
            reason: String(data.reason ?? ''),
            suggestedChild,
            createdAt: toIso(data.createdAt),
          }
        })
      )
      requests.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      return { requests }
    }
  )

  async function loadPending(db: Db, orgId: string, id: string, reply: FastifyReply) {
    const ref = db.doc(`${requestsPath(orgId)}/${id}`)
    const snap = await ref.get()
    if (!snap.exists) {
      reply.code(404).send({ error: 'Request not found' })
      return null
    }
    if (snap.data()?.status !== 'pending') {
      reply.code(409).send({ error: 'This request has already been decided' })
      return null
    }
    return { ref, data: snap.data()! }
  }

  fastify.post<{
    Params: { orgId: string; id: string }
    Body: z.infer<typeof approveBodySchema>
  }>(
    '/orgs/:orgId/join-requests/:id/approve',
    {
      config: { rateLimit: RATE_STAFF },
      schema: {
        tags: ['Invitations'],
        summary: 'Confirm a parent: link them to an existing child or create the child',
      },
    },
    async (request, reply) => {
      const { orgId, id } = request.params
      const member = await memberOnly(request, reply, orgId)
      if (!member) return
      const parsed = approveBodySchema.safeParse(request.body ?? {})
      if (!parsed.success) return reply.code(400).send({ error: 'Invalid request' })

      const db = getFirestore()
      const pending = await loadPending(db, orgId, id, reply)
      if (!pending) return
      const data = pending.data
      const parentUid = String(data.parentUid)

      let childId = parsed.data.childId ?? null
      if (childId) {
        const claimed = await claimChild(
          db,
          orgId,
          childId,
          parentUid,
          normalizeDob(data.dateOfBirth)
        )
        if (!claimed) {
          return reply.code(409).send({ error: 'That child is already connected to a parent' })
        }
      } else {
        const room = await checkOrgCanAddChild(orgId)
        if (!room.ok) return reply.code(403).send({ error: room.error, upgradeRequired: true })
        childId = await createChildForParent(db, orgId, parentUid, {
          firstName: String(data.childFirstName ?? data.childName),
          lastName: data.childLastName ?? undefined,
          dateOfBirth: String(data.dateOfBirth),
        })
      }

      await connectParentToOrg(db, { orgId, parentUid, source: 'join_request' })
      await pending.ref.update({
        status: 'approved',
        decidedAt: admin.firestore.Timestamp.now(),
        decidedBy: member.uid,
        resultChildId: childId,
      })
      await notifySafely(request.log, [parentUid], {
        orgId,
        role: 'parent',
        type: 'join_decided',
        category: 'organizationUpdates',
        title: 'Nuroo',
        body: 'Организация подтвердила ваше подключение. Откройте приложение.',
        metadata: { orgId, deepLink: `/organizations/${orgId}/feed` },
        channel: 'both',
        dedupKey: `join_decided:${id}`,
      })
      return { ok: true, childId }
    }
  )

  fastify.post<{ Params: { orgId: string; id: string } }>(
    '/orgs/:orgId/join-requests/:id/reject',
    {
      config: { rateLimit: RATE_STAFF },
      schema: { tags: ['Invitations'], summary: 'Decline a parent request' },
    },
    async (request, reply) => {
      const { orgId, id } = request.params
      const member = await memberOnly(request, reply, orgId)
      if (!member) return
      const db = getFirestore()
      const pending = await loadPending(db, orgId, id, reply)
      if (!pending) return

      await pending.ref.update({
        status: 'rejected',
        decidedAt: admin.firestore.Timestamp.now(),
        decidedBy: member.uid,
      })
      await notifySafely(request.log, [String(pending.data.parentUid)], {
        orgId,
        role: 'parent',
        type: 'join_decided',
        category: 'organizationUpdates',
        title: 'Nuroo',
        body: 'Организация не смогла подтвердить заявку. Свяжитесь с ней напрямую.',
        metadata: { orgId },
        channel: 'both',
        dedupKey: `join_decided:${id}`,
      })
      return { ok: true }
    }
  )
}
