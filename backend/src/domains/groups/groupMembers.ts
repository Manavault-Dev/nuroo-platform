/**
 * A group's members as people see them: the children, each with its parent if one has
 * connected. And the children that can still be added: the centre's roster, within the
 * person's branch.
 *
 * Who changes the members: the specialist who runs the group, and any administrator of the
 * centre (an administrator names the group's owner).
 */
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { DocumentData, Firestore } from 'firebase-admin/firestore'

import { memberBranchScope, requireOrgMember } from '../../infrastructure/auth/rbac.js'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { pickStoredProfileName } from '../children/children.service.js'
import { childIdsOfGroup } from './groupRoster.js'
import { COLLECTIONS, resolveUserName } from './groups.service.js'

export interface GroupChild {
  childId: string
  name: string
  age: number | null
  parentUserId: string | null
  parentName: string | null
  parentEmail: string | null
  addedAt: string | null
}

export interface GroupCandidate {
  childId: string
  name: string
  age: number | null
  parentName: string | null
  inGroup: boolean
}

export interface ManagedGroup {
  db: Firestore
  uid: string
  ownerId: string
  isAdmin: boolean
  branchScope: string | null
  group: DocumentData
}

/** The group the caller may change the members of; answered (403/404) and null when not. */
export async function requireManagedGroup(
  request: FastifyRequest,
  reply: FastifyReply,
  orgId: string,
  groupId: string,
  askedOwnerId: string | undefined
): Promise<ManagedGroup | null> {
  const member = await requireOrgMember(request, reply, orgId)
  if (reply.sent) return null
  const uid = request.user!.uid
  const isAdmin = member.role === 'org_admin'
  if (!isAdmin && askedOwnerId && askedOwnerId !== uid) {
    reply.code(403).send({ error: 'You can only change your own groups', code: 'NOT_YOUR_GROUP' })
    return null
  }
  const ownerId = (isAdmin && askedOwnerId) || uid
  const db = getFirestore()
  const snap = await db.doc(`${COLLECTIONS.SPECIALIST_GROUPS(ownerId)}/${groupId}`).get()
  if (!snap.exists || snap.data()?.orgId !== orgId) {
    reply.code(404).send({ error: 'Group not found', code: 'GROUP_NOT_FOUND' })
    return null
  }
  return { db, uid, ownerId, isAdmin, branchScope: memberBranchScope(member), group: snap.data()! }
}

const ageOf = (d: DocumentData | undefined): number | null => {
  const age = d?.age ?? d?.childAge
  if (typeof age === 'number' && Number.isFinite(age)) return age
  if (typeof d?.dateOfBirth === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d.dateOfBirth)) {
    const born = new Date(`${d.dateOfBirth.slice(0, 10)}T00:00:00Z`)
    const now = new Date()
    let years = now.getUTCFullYear() - born.getUTCFullYear()
    const before =
      now.getUTCMonth() < born.getUTCMonth() ||
      (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() < born.getUTCDate())
    if (before) years--
    return years >= 0 && years < 30 ? years : null
  }
  return null
}

/** Children by id: the centre's record of each, and the child's own record for what it lacks. */
async function loadChildren(db: Firestore, orgId: string, ids: string[]) {
  if (ids.length === 0) return new Map<string, { org: DocumentData; own?: DocumentData }>()
  const [orgSnaps, ownSnaps] = await Promise.all([
    db.getAll(...ids.map((id) => db.doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${id}`))),
    db.getAll(...ids.map((id) => db.doc(`${COLLECTIONS.CHILDREN}/${id}`))),
  ])
  const out = new Map<string, { org: DocumentData; own?: DocumentData }>()
  orgSnaps.forEach((s, i) => {
    if (s.exists) out.set(s.id, { org: s.data()!, own: ownSnaps[i]?.data() })
  })
  return out
}

const nameOf = (c: { org: DocumentData; own?: DocumentData }) =>
  pickStoredProfileName(c.org) ?? pickStoredProfileName(c.own) ?? ''

const parentOf = (org: DocumentData): string | null =>
  typeof org.parentUserId === 'string' && org.parentUserId ? org.parentUserId : null

async function parentNames(db: Firestore, uids: Array<string | null>) {
  const unique = [...new Set(uids.filter((u): u is string => !!u))]
  const found = await Promise.all(
    unique.map(async (u) => [u, await resolveUserName(db, u)] as const)
  )
  return new Map(found)
}

const inScope = (org: DocumentData, branchScope: string | null) =>
  !branchScope || (org.branchId ?? null) === branchScope

/** The group's children on the centre's roster, by name. */
export async function describeGroupChildren(
  db: Firestore,
  orgId: string,
  ownerId: string,
  groupId: string,
  group: DocumentData
): Promise<GroupChild[]> {
  const ids = await childIdsOfGroup(db, ownerId, groupId, group)
  const children = await loadChildren(db, orgId, ids)
  const roster = ids.filter((id) => children.get(id)?.org.assigned === true)
  const added = new Map(
    (await db.collection(`specialists/${ownerId}/groups/${groupId}/roster`).get()).docs.map(
      (d) => [d.id, d.data().addedAt?.toDate?.()?.toISOString?.() ?? null] as const
    )
  )
  const parents = await parentNames(
    db,
    roster.map((id) => parentOf(children.get(id)!.org))
  )
  return roster
    .map((id) => {
      const c = children.get(id)!
      const parentUserId = parentOf(c.org)
      const parent = parentUserId ? parents.get(parentUserId) : undefined
      return {
        childId: id,
        name: nameOf(c),
        age: ageOf(c.own) ?? ageOf(c.org),
        parentUserId,
        parentName: parent?.name ?? null,
        parentEmail: parent?.email ?? null,
        addedAt: added.get(id) ?? null,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

/** The centre's children the caller may put in this group (those already in it marked). */
export async function listGroupCandidates(
  managed: ManagedGroup,
  orgId: string,
  groupId: string
): Promise<GroupCandidate[]> {
  const { db, ownerId, branchScope, group } = managed
  const [rosterSnap, members] = await Promise.all([
    db.collection(COLLECTIONS.ORG_CHILDREN(orgId)).where('assigned', '==', true).get(),
    childIdsOfGroup(db, ownerId, groupId, group),
  ])
  const inGroup = new Set(members)
  const docs = rosterSnap.docs.filter((d) => inScope(d.data(), branchScope))
  const children = await loadChildren(
    db,
    orgId,
    docs.map((d) => d.id)
  )
  const parents = await parentNames(
    db,
    docs.map((d) => parentOf(d.data()))
  )
  return docs
    .map((d) => {
      const c = children.get(d.id) ?? { org: d.data() }
      const parentUserId = parentOf(d.data())
      return {
        childId: d.id,
        name: nameOf(c),
        age: ageOf(c.own) ?? ageOf(c.org),
        parentName: parentUserId ? (parents.get(parentUserId)?.name ?? null) : null,
        inGroup: inGroup.has(d.id),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

/** The ids among these that are not children the caller may put in a group. */
export async function childrenNotAvailable(
  managed: ManagedGroup,
  orgId: string,
  childIds: string[]
): Promise<string[]> {
  const children = await loadChildren(managed.db, orgId, childIds)
  return childIds.filter((id) => {
    const org = children.get(id)?.org
    return !org || org.assigned !== true || !inScope(org, managed.branchScope)
  })
}
