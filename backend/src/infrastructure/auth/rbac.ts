import { FastifyRequest, FastifyReply } from 'fastify'
import { getFirestore } from '../database/firebase.js'
import { config } from '../../config/index.js'
import type { OrgMember } from '../../shared/types/domain.js'

function normalizeOrgRole(role: unknown): OrgMember['role'] {
  // `independent_specialist` is how a solo owner's record was written when they created
  // their own organization: they run it, so they administer it.
  return role === 'org_admin' || role === 'admin' || role === 'independent_specialist'
    ? 'org_admin'
    : 'specialist'
}

async function recoverIndexedMembership(
  db: ReturnType<typeof getFirestore>,
  orgId: string,
  uid: string,
  /** an admin removed them on purpose: only the owner check may bring them back */
  removed = false
): Promise<OrgMember | null> {
  const now = new Date()
  const memberRef = db.doc(`organizations/${orgId}/members/${uid}`)

  // Run all recovery lookups in parallel
  const [orgSnap, userOrgSnap, specialistSnap] = await Promise.all([
    db.doc(`organizations/${orgId}`).get(),
    db.doc(`specialists/${uid}/organizations/${orgId}`).get(),
    db.doc(`specialists/${uid}`).get(),
  ])

  const orgData = orgSnap.exists ? orgSnap.data() : null

  // Check 1: user created the org
  if (orgData?.createdBy === uid) {
    await memberRef.set(
      { uid, role: 'org_admin', status: 'active', addedAt: now, updatedAt: now },
      { merge: true }
    )
    return { uid, role: 'org_admin', status: 'active', addedAt: now }
  }

  if (removed) return null

  // Check 2: specialists/{uid}.orgId points to this org. Joining by invite writes this too,
  // so the role comes from the same profile (an invited specialist stays a specialist);
  // only old owner profiles without a role fall back to admin.
  const specialistData = specialistSnap.exists ? specialistSnap.data() : undefined
  if (specialistData?.orgId === orgId) {
    const role = specialistData.role ? normalizeOrgRole(specialistData.role) : 'org_admin'
    await memberRef.set(
      { uid, role, status: 'active', addedAt: now, updatedAt: now },
      { merge: true }
    )
    return { uid, role, status: 'active', addedAt: now }
  }

  // Check 3: user has an active entry in specialists/{uid}/organizations/{orgId}
  const userOrgData = userOrgSnap.exists ? userOrgSnap.data() : null
  if (userOrgData?.status === 'active') {
    const role = normalizeOrgRole(userOrgData.role)
    await memberRef.set(
      { uid, role, status: 'active', addedAt: now, updatedAt: now },
      { merge: true }
    )
    return { uid, role, status: 'active', addedAt: now }
  }

  return null
}

export async function requireOrgMember(
  request: FastifyRequest,
  reply: FastifyReply,
  orgId: string
): Promise<OrgMember> {
  if (!request.user) {
    return reply.code(401).send({ error: 'Unauthorized' }) as never
  }

  const db = getFirestore()
  const { uid } = request.user

  if (request.user.claims?.superAdmin === true) {
    return {
      uid,
      role: 'org_admin',
      status: 'active',
      addedAt: new Date(),
    }
  }

  const memberRef = db.doc(`organizations/${orgId}/members/${uid}`)
  const memberSnap = await memberRef.get()

  if (!memberSnap.exists) {
    const recoveredMember = await recoverIndexedMembership(db, orgId, uid)
    if (recoveredMember) return recoveredMember

    request.log.warn(
      { orgId, uid },
      '[ORG_MEMBER_FORBIDDEN] User is not indexed as an organization member'
    )
    return reply.code(403).send({ error: 'Not a member of this organization' }) as never
  }

  const data = memberSnap.data()
  if (data?.status !== 'active') {
    // Someone an admin removed stays removed — only the owner can't be locked out.
    const removed = Boolean(data?.removedAt)
    const recoveredMember = await recoverIndexedMembership(db, orgId, uid, removed)
    if (recoveredMember) return recoveredMember

    return reply.code(403).send({ error: 'Member account is not active' }) as never
  }

  // A valid, active member record already exists — trust it as-is. Do NOT
  // re-run recoverIndexedMembership here: it force-writes 'org_admin' back to
  // Firestore for the org's creator/primary specialist, which silently
  // reverted any explicit demotion to 'specialist' made via the team UI on
  // that member's very next request. Recovery is only for genuinely missing
  // or inactive membership records (handled above).
  const role = normalizeOrgRole(data.role)

  return {
    uid: request.user.uid,
    role,
    status: data.status,
    addedAt: data.addedAt?.toDate() || new Date(),
    branchId: data.branchId ?? null,
    branchRole: data.branchRole ?? null,
  }
}

/**
 * Resolves the branch a member is restricted to, or `null` for HQ-level access
 * (sees every branch — the default for every member unless explicitly assigned).
 */
export function memberBranchScope(member: OrgMember): string | null {
  return member.branchId ?? null
}

export async function requireChildAccess(
  request: FastifyRequest,
  reply: FastifyReply,
  orgId: string,
  childId: string
): Promise<string> {
  if (!request.user) {
    return reply.code(401).send({ error: 'Unauthorized' }) as never
  }

  const db = getFirestore()
  const { uid } = request.user

  const memberRef = db.doc(`organizations/${orgId}/members/${uid}`)
  const memberSnap = await memberRef.get()

  if (!memberSnap.exists) {
    return reply.code(403).send({ error: 'Not a member of this organization' }) as never
  }

  const memberData = memberSnap.data()
  if (memberData?.status !== 'active') {
    return reply.code(403).send({ error: 'Member account is not active' }) as never
  }

  const role = normalizeOrgRole(memberData.role)

  const orgChildrenRef = db.collection(`organizations/${orgId}/children`)
  const directAssignmentRef = orgChildrenRef.doc(childId)
  const directAssignmentSnap = await directAssignmentRef.get()

  let resolvedChildId = childId
  let assignmentSnap = directAssignmentSnap

  if (!assignmentSnap.exists) {
    const byParentSnap = await orgChildrenRef
      .where('parentUserId', '==', childId)
      .where('assigned', '==', true)
      .limit(2)
      .get()

    if (byParentSnap.empty) {
      return reply.code(404).send({ error: 'Child not assigned to this organization' }) as never
    }
    if (byParentSnap.size > 1) {
      return reply.code(409).send({
        error: 'Multiple children found for this identifier. Please use a childId.',
      }) as never
    }

    resolvedChildId = byParentSnap.docs[0].id
    assignmentSnap = byParentSnap.docs[0]
  }

  if (role === 'org_admin') {
    const child = assignmentSnap.exists ? assignmentSnap.data() : undefined
    // A child in the archive: its administrators read the history; nothing is added to it.
    const branch = (memberData.branchId as string | null | undefined) ?? null
    if (
      child?.assigned === false &&
      child.isDemo !== true &&
      (!branch || (child.branchId ?? null) === branch)
    ) {
      if (request.method === 'GET') return resolvedChildId
      return reply.code(409).send({
        error: 'Ребёнок в архиве: верните его, чтобы вносить изменения',
        code: 'CHILD_ARCHIVED',
      }) as never
    }
    if (child?.assigned !== true) {
      return reply.code(404).send({ error: 'Child not assigned to this organization' }) as never
    }

    return resolvedChildId
  }

  // A specialist works with every child of the organization, like an administrator (founder's
  // decision, Dec 2026) — inside their branch when they belong to one.
  if (role === 'specialist') {
    const child = assignmentSnap.exists ? assignmentSnap.data() : undefined
    if (child?.assigned !== true) {
      return reply.code(404).send({ error: 'Child not assigned to this organization' }) as never
    }
    const branch = (memberData.branchId as string | null | undefined) ?? null
    if (branch && (child.branchId ?? null) !== branch) {
      return reply.code(404).send({ error: 'Child not assigned to this organization' }) as never
    }
    return resolvedChildId
  }

  return reply.code(403).send({ error: 'Invalid role' }) as never
}

export async function requireOrgAdmin(
  request: FastifyRequest,
  reply: FastifyReply,
  orgId: string
): Promise<OrgMember> {
  const member = await requireOrgMember(request, reply, orgId)
  if (reply.sent) return member
  if (member.role !== 'org_admin') {
    return reply
      .code(403)
      .send({ error: 'Only organization admins can perform this action' }) as never
  }
  return member
}

/**
 * Platform admin = the founder/staff who run Nuroo itself. Accepted proofs, in order:
 *  1. the `x-platform-admin-key` header (server-to-server scripts),
 *  2. a custom claim: `platform_admin` (current name) or `superAdmin` (what the
 *     `npm run set-super-admin` script sets),
 *  3. the `users/{uid}.platformRole = 'platform_admin'` flag the admin UI and
 *     firestore.rules have always honoured. Clients cannot write that field
 *     (see firestore.rules), so trusting it here is safe.
 *
 * Before this accepted all three, an account the UI treated as admin (flag only)
 * got "Platform admin access required" from every admin endpoint.
 */
export async function requirePlatformAdmin(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const headerKey = request.headers['x-platform-admin-key']
  if (config.PLATFORM_ADMIN_SECRET && headerKey === config.PLATFORM_ADMIN_SECRET) return

  const claims = request.user?.claims as Record<string, unknown> | undefined
  if (claims?.platform_admin === true || claims?.superAdmin === true) return

  const uid = request.user?.uid
  if (uid) {
    try {
      const snap = await getFirestore().doc(`users/${uid}`).get()
      if (snap.exists && snap.data()?.platformRole === 'platform_admin') return
    } catch {
      // A lookup failure must never grant access — fall through to the 403.
    }
  }

  return reply
    .code(403)
    .send({ error: 'Platform admin access required', code: 'PLATFORM_ADMIN_REQUIRED' }) as never
}
