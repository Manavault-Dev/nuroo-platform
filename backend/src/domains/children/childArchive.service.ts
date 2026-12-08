/**
 * Archiving and restoring a child (see childArchive.ts for the rules).
 */
import admin from 'firebase-admin'
import type { Firestore } from 'firebase-admin/firestore'

import { writeAudit } from '../../infrastructure/audit/audit.js'
import { returnChildToGroups } from '../groups/groupRoster.js'
import { getSpecialistDisplayName } from '../groups/groups.service.js'
import { recordInvoiceEvent } from '../payments/invoiceEvents.js'
import { paidAmountOf } from '../payments/invoicePayments.js'
import { todayInOrgTime } from '../payments/invoiceReport.js'
import {
  archiveStateOf,
  chargesAfterLeaving,
  parentToRestore,
  planStartOnReturn,
  type ArchiveInput,
  type ArchiveState,
  type GroupLink,
} from './childArchive.js'
import { COLLECTIONS, connectParentToOrg, removeChildFromOrg } from './children.service.js'
import { forgetPastCentre, recordPastCentre } from './parentHistory.service.js'

const OWED = ['pending', 'upcoming', 'overdue']
const IN_LIMIT = 30
const round2 = (n: number) => Math.round(n * 100) / 100
const INVOICES = (orgId: string) => `organizations/${orgId}/invoices`

const chunks = <T>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / IN_LIMIT) }, (_, i) =>
    list.slice(i * IN_LIMIT, (i + 1) * IN_LIMIT)
  )

/** What each child still owes the centre. */
async function debtsOf(db: Firestore, orgId: string, childIds: string[]) {
  const debt = new Map<string, number>()
  for (const part of chunks(childIds)) {
    // One `in` per query: Firestore refuses a query whose `in` lists multiply past 30
    // (30 children × 3 statuses would be 90), so the status is checked here.
    const snap = await db.collection(INVOICES(orgId)).where('childId', 'in', part).get()
    for (const d of snap.docs) {
      const i = d.data()
      if (!OWED.includes(String(i.status))) continue
      const left = Math.max(0, Number(i.amount) - paidAmountOf(i as never))
      debt.set(String(i.childId), round2((debt.get(String(i.childId)) ?? 0) + left))
    }
  }
  return debt
}

export type ArchiveResult =
  | { ok: true; canceledCharges: number; debt: number }
  | { ok: false; code: 'NOT_FOUND' | 'ALREADY_ARCHIVED' }

export async function archiveChild(
  db: Firestore,
  orgId: string,
  childId: string,
  input: ArchiveInput,
  actorUid: string
): Promise<ArchiveResult> {
  const ref = db.doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${childId}`)
  const snap = await ref.get()
  if (!snap.exists) return { ok: false, code: 'NOT_FOUND' }
  if (snap.data()?.assigned === false) return { ok: false, code: 'ALREADY_ARCHIVED' }

  // Off the roster, out of the groups; the parent leaves the centre if this was their only child.
  const { groups, parentUid } = await removeChildFromOrg(db, orgId, childId, actorUid)
  const now = admin.firestore.Timestamp.now()
  await ref.update({
    archived: {
      reason: input.reason,
      leftOn: input.leftOn,
      note: input.note,
      at: now,
      by: actorUid,
      groups,
      parentUserId: parentUid,
    },
    updatedAt: now,
  })
  // the parent keeps the history of this time, to read
  if (parentUid) await recordPastCentre(db, parentUid, orgId, childId)

  // Billing stops: the plan's charges for the months after leaving are taken back.
  const open = await db
    .collection(INVOICES(orgId))
    .where('childId', '==', childId)
    .where('status', 'in', OWED)
    .get()
  const toCancel = chargesAfterLeaving(
    open.docs.map((d) => ({ id: d.id, ...(d.data() as { status: string; amount: number }) })),
    childId,
    input.leftOn
  )
  for (const charge of toCancel) {
    await db
      .doc(`${INVOICES(orgId)}/${charge.id}`)
      .set(
        { status: 'canceled', canceledReason: 'child_archived', updatedAt: new Date() },
        { merge: true }
      )
    await recordInvoiceEvent(db, orgId, charge.id, {
      type: 'status_changed',
      cause: 'staff_cancel',
      actorRole: 'staff',
      actorId: actorUid,
      from: charge.status,
      to: 'canceled',
      amount: charge.amount,
      note: 'Ребёнок в архиве',
    })
  }
  // The old per-child plans of the daily billing run stop too.
  const legacy = await db
    .collection(`organizations/${orgId}/childBillingProfiles`)
    .where('childId', '==', childId)
    .where('status', 'in', ['active', 'paused'])
    .get()
  for (const d of legacy.docs) {
    await d.ref.set(
      { status: 'canceled', canceledReason: 'child_archived', updatedAt: new Date() },
      { merge: true }
    )
  }

  writeAudit({
    db,
    orgId,
    entityType: 'child',
    entityId: childId,
    action: 'child.archived',
    actorId: actorUid,
    actorRole: 'org_admin',
    after: { reason: input.reason, leftOn: input.leftOn, canceledCharges: toCancel.length },
    reason: input.note,
  })

  const debt = (await debtsOf(db, orgId, [childId])).get(childId) ?? 0
  return { ok: true, canceledCharges: toCancel.length, debt }
}

export type RestoreResult =
  | { ok: true; parentReconnected: boolean; groupsRestored: number }
  | { ok: false; code: 'NOT_FOUND' | 'NOT_ARCHIVED' }

export async function restoreChild(
  db: Firestore,
  orgId: string,
  childId: string,
  actorUid: string,
  now = new Date()
): Promise<RestoreResult> {
  const ref = db.doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${childId}`)
  const snap = await ref.get()
  const data = snap.data()
  if (!snap.exists || !data) return { ok: false, code: 'NOT_FOUND' }
  if (data.assigned !== false) return { ok: false, code: 'NOT_ARCHIVED' }

  // The parent comes back with the child, when the account still exists.
  let parentUid = parentToRestore(data)
  if (parentUid && !(await db.doc(`users/${parentUid}`).get()).exists) parentUid = null

  const del = admin.firestore.FieldValue.delete()
  const ts = admin.firestore.Timestamp.fromDate(now)
  const fee = data.fee as { from?: unknown } | undefined
  await ref.update({
    assigned: true,
    restoredAt: ts,
    restoredBy: actorUid,
    archived: del,
    removedAt: del,
    removedBy: del,
    disconnectedAt: del,
    ...(parentUid ? { parentUserId: parentUid, previousParentUserId: del } : {}),
    // the months away are not owed
    ...(fee && typeof fee.from === 'string'
      ? { 'fee.from': planStartOnReturn(fee.from, todayInOrgTime(now).slice(0, 7)) }
      : {}),
    updatedAt: ts,
  })
  if (parentUid) {
    await connectParentToOrg(db, { orgId, parentUid, source: 'restore' })
    await forgetPastCentre(db, parentUid, orgId, childId)
  }

  const groups = ((data.archived as { groups?: GroupLink[] } | undefined)?.groups ?? []).filter(
    (g) => g && typeof g.specialistId === 'string' && typeof g.groupId === 'string'
  )
  const groupsRestored = await returnChildToGroups(db, orgId, childId, groups, actorUid)

  writeAudit({
    db,
    orgId,
    entityType: 'child',
    entityId: childId,
    action: 'child.restored',
    actorId: actorUid,
    actorRole: 'org_admin',
    before: { reason: archiveStateOf(data)?.reason ?? null },
    after: { parentReconnected: !!parentUid, groupsRestored },
  })
  return { ok: true, parentReconnected: !!parentUid, groupsRestored }
}

export interface FormerParent {
  uid: string
  name: string | null
  phone: string | null
  whatsapp: string | null
}

export interface ArchivedChild extends ArchiveState {
  childId: string
  name: string
  branchId: string | null
  archivedByName: string | null
  debt: number
  /** the parent the child had, with the contacts the centre kept */
  parent: FormerParent | null
}

/** The parent to show: the one restoring brings back, else the one who left on their own. */
const shownParentOf = (data: Record<string, unknown>): string | null =>
  parentToRestore(data) ??
  (typeof data.previousParentUserId === 'string' ? data.previousParentUserId : null)

/** Who the parent was: the centre's record of them (kept in its archive), then the account. */
async function formerParentsOf(db: Firestore, orgId: string, uids: string[]) {
  const out = new Map<string, FormerParent>()
  const unique = [...new Set(uids)]
  if (unique.length === 0) return out
  const [records, users] = await Promise.all([
    db.getAll(...unique.map((uid) => db.doc(`${COLLECTIONS.ORG_PARENTS(orgId)}/${uid}`))),
    db.getAll(...unique.map((uid) => db.doc(`users/${uid}`))),
  ])
  unique.forEach((uid, i) => {
    const r = records[i].data() ?? {}
    const u = users[i].data() ?? {}
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
    out.set(uid, {
      uid,
      name: text(r.fullName) ?? text(r.name) ?? text(u.fullName) ?? text(u.displayName),
      phone: text(r.phone) ?? text(u.phone) ?? text(u.phoneNumber),
      whatsapp: text(r.whatsapp),
    })
  })
  return out
}

/** The organization's archive, the last to leave first. */
export async function listArchivedChildren(
  db: Firestore,
  orgId: string,
  branchScope: string | null
): Promise<ArchivedChild[]> {
  const snap = await db
    .collection(COLLECTIONS.ORG_CHILDREN(orgId))
    .where('assigned', '==', false)
    .get()
  const docs = snap.docs.filter(
    (d) => d.data().isDemo !== true && (!branchScope || (d.data().branchId ?? null) === branchScope)
  )
  const debts = await debtsOf(
    db,
    orgId,
    docs.map((d) => d.id)
  )
  const parents = await formerParentsOf(
    db,
    orgId,
    docs.map((d) => shownParentOf(d.data())).filter((uid): uid is string => !!uid)
  )
  const names = new Map<string, string | null>()
  const nameOf = async (uid: string | null) => {
    if (!uid) return null
    if (!names.has(uid)) names.set(uid, await getSpecialistDisplayName(db, uid).catch(() => null))
    return names.get(uid) ?? null
  }

  const out: ArchivedChild[] = []
  for (const d of docs) {
    const data = d.data()
    const state = archiveStateOf(data)
    if (!state) continue
    out.push({
      childId: d.id,
      name: String(data.childName || data.name || '') || 'Без имени',
      branchId: (data.branchId as string | null | undefined) ?? null,
      ...state,
      archivedByName: await nameOf(state.archivedBy),
      debt: debts.get(d.id) ?? 0,
      parent: parents.get(shownParentOf(data) ?? '') ?? null,
    })
  }
  return out.sort((a, b) => (b.leftOn ?? '').localeCompare(a.leftOn ?? ''))
}
