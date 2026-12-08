/**
 * Who is in a group: children. A child belongs to a group whether or not a parent has
 * connected yet; the parent reaches the group (its news, its homework) through the child,
 * from the day they connect.
 *
 *   specialists/{owner}/groups/{groupId}/roster/{childId}   { childId, addedAt, addedBy }
 *
 * Not `children`: that name is read across the whole database as the centres' children.
 *
 * Groups made before the roster kept families instead: `parents/{parentUid}` holding
 * `childIds`, and a few a `childIds` list on the group itself. Reading takes all three; the
 * first change to such a group moves it onto the roster for good.
 *
 * Everything that asks who is in a group asks here.
 */
import { FieldValue, Timestamp, type DocumentData, type Firestore } from 'firebase-admin/firestore'

import type { GroupLink } from '../children/childArchive.js'

const GROUPS = (ownerId: string) => `specialists/${ownerId}/groups`
const GROUP = (ownerId: string, groupId: string) => `${GROUPS(ownerId)}/${groupId}`
export const GROUP_ROSTER = (ownerId: string, groupId: string) =>
  `${GROUP(ownerId, groupId)}/roster`
/** Families, the way groups were kept before the roster. Read, then moved; never written. */
const LEGACY_PARENTS = (ownerId: string, groupId: string) => `${GROUP(ownerId, groupId)}/parents`

const idsIn = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && !!v) : []

/** The children of one group, the earliest added first. */
export async function childIdsOfGroup(
  db: Firestore,
  ownerId: string,
  groupId: string,
  group?: DocumentData
): Promise<string[]> {
  const [roster, families, groupData] = await Promise.all([
    db.collection(GROUP_ROSTER(ownerId, groupId)).get(),
    db.collection(LEGACY_PARENTS(ownerId, groupId)).get(),
    group
      ? Promise.resolve(group)
      : db
          .doc(GROUP(ownerId, groupId))
          .get()
          .then((s) => s.data()),
  ])
  const ids = new Set<string>()
  const added = (d: DocumentData) =>
    typeof d.addedAt?.toMillis === 'function' ? (d.addedAt as Timestamp).toMillis() : 0
  roster.docs
    .map((d) => ({ id: d.id, at: added(d.data()) }))
    .sort((a, b) => a.at - b.at)
    .forEach((d) => ids.add(d.id))
  for (const f of families.docs) idsIn(f.data().childIds).forEach((id) => ids.add(id))
  idsIn(groupData?.childIds).forEach((id) => ids.add(id))
  return [...ids]
}

/** The groups one specialist runs in this organization. */
async function groupsOf(db: Firestore, ownerId: string, orgId: string) {
  return (await db.collection(GROUPS(ownerId)).where('orgId', '==', orgId).get()).docs
}

/** Every child in any group of this specialist in this organization. */
export async function childIdsInGroupsOf(
  db: Firestore,
  ownerId: string,
  orgId: string
): Promise<Set<string>> {
  const groups = await groupsOf(db, ownerId, orgId)
  const lists = await Promise.all(groups.map((g) => childIdsOfGroup(db, ownerId, g.id, g.data())))
  return new Set(lists.flat())
}

/**
 * Puts an older group's families onto the roster, once. Writes first, then clears the old
 * records: stopped half way, the group reads the same (both are read, duplicates merge), and
 * the next change finishes the move.
 */
export async function moveToRoster(db: Firestore, ownerId: string, groupId: string): Promise<void> {
  const groupRef = db.doc(GROUP(ownerId, groupId))
  const [families, groupSnap] = await Promise.all([
    db.collection(LEGACY_PARENTS(ownerId, groupId)).get(),
    groupRef.get(),
  ])
  const listed = idsIn(groupSnap.data()?.childIds)
  if (families.empty && listed.length === 0) return

  const when = new Map<string, unknown>()
  for (const f of families.docs) {
    for (const id of idsIn(f.data().childIds)) {
      if (!when.has(id)) when.set(id, f.data().addedAt ?? null)
    }
  }
  for (const id of listed) if (!when.has(id)) when.set(id, null)

  const now = Timestamp.now()
  for (const [childId, addedAt] of when) {
    await db
      .doc(`${GROUP_ROSTER(ownerId, groupId)}/${childId}`)
      .set({ childId, addedAt: addedAt ?? now, addedBy: null }, { merge: true })
  }
  for (const f of families.docs) await f.ref.delete()
  if (groupSnap.exists && groupSnap.data()?.childIds !== undefined) {
    await groupRef.update({ childIds: FieldValue.delete() })
  }
}

/** Adds the children not yet in the group. Returns how many were added. */
export async function addChildrenToGroup(
  db: Firestore,
  ownerId: string,
  groupId: string,
  childIds: string[],
  addedBy: string | null
): Promise<number> {
  await moveToRoster(db, ownerId, groupId)
  const now = Timestamp.now()
  let added = 0
  for (const childId of [...new Set(childIds)]) {
    const ref = db.doc(`${GROUP_ROSTER(ownerId, groupId)}/${childId}`)
    if ((await ref.get()).exists) continue
    await ref.set({ childId, addedAt: now, addedBy })
    added++
  }
  return added
}

/** Takes one child out of the group. Returns whether it was there. */
export async function removeChildFromGroup(
  db: Firestore,
  ownerId: string,
  groupId: string,
  childId: string
): Promise<boolean> {
  await moveToRoster(db, ownerId, groupId)
  const ref = db.doc(`${GROUP_ROSTER(ownerId, groupId)}/${childId}`)
  if (!(await ref.get()).exists) return false
  await ref.delete()
  return true
}

/** A deleted group takes its members list with it. */
export async function clearGroupRoster(
  db: Firestore,
  ownerId: string,
  groupId: string
): Promise<void> {
  const [roster, families] = await Promise.all([
    db.collection(GROUP_ROSTER(ownerId, groupId)).get(),
    db.collection(LEGACY_PARENTS(ownerId, groupId)).get(),
  ])
  for (const d of [...roster.docs, ...families.docs]) await d.ref.delete()
}

/**
 * Takes children out of every group of the organization (they left the centre). Returns where
 * each one was, so the archive can put it back.
 */
export async function removeChildrenFromOrgGroups(
  db: Firestore,
  orgId: string,
  childIds: string[]
): Promise<Map<string, GroupLink[]>> {
  const leaving = new Set(childIds)
  const links = new Map<string, GroupLink[]>()
  if (leaving.size === 0) return links
  const members = await db.collection(`organizations/${orgId}/members`).get()
  for (const m of members.docs) {
    for (const g of await groupsOf(db, m.id, orgId)) {
      const ids = await childIdsOfGroup(db, m.id, g.id, g.data())
      for (const childId of ids.filter((id) => leaving.has(id))) {
        await removeChildFromGroup(db, m.id, g.id, childId)
        links.set(childId, [...(links.get(childId) ?? []), { specialistId: m.id, groupId: g.id }])
      }
    }
  }
  return links
}

/** The same for one child. */
export async function removeChildFromOrgGroups(
  db: Firestore,
  orgId: string,
  childId: string
): Promise<GroupLink[]> {
  return (await removeChildrenFromOrgGroups(db, orgId, [childId])).get(childId) ?? []
}

/** Puts a returning child back into the groups it left, those that still exist. */
export async function returnChildToGroups(
  db: Firestore,
  orgId: string,
  childId: string,
  links: GroupLink[],
  actorUid: string
): Promise<number> {
  let returned = 0
  for (const link of links) {
    const snap = await db.doc(GROUP(link.specialistId, link.groupId)).get()
    if (!snap.exists || snap.data()?.orgId !== orgId) continue
    await addChildrenToGroup(db, link.specialistId, link.groupId, [childId], actorUid)
    returned++
  }
  return returned
}
