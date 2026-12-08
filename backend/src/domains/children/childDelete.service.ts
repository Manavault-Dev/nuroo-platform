/**
 * Deleting children from the archive, for good. An administrator picks the children; each one
 * is checked on its own and either deleted or reported back with the reason it was not.
 *
 * Deleted: the centre's record of the child with everything under it (diagnostics, journal),
 * its attendance marks, AI reports and billing settings, the private news posts about it
 * (with their photos), and the child's place in the parent's past centres.
 *
 * The child's own record (`children/{id}`) holds what the centre wrote too: the profile,
 * specialists' notes, homework. A child the centre added itself, never joined by a parent,
 * goes entirely. A parent's child stays theirs: only what this centre wrote is taken out of
 * it (its notes, the homework it gave and nobody did, the clinical fields of the profile).
 *
 * Kept: the money. Charges and payments stay so the centre's totals and receipts for past
 * months do not change; each charge keeps the child's name, as accounting records do.
 *
 * Refused: a child on the roster (archive it first), outside the administrator's branch, or
 * one that still owes money (settle or cancel the charge first).
 */
import { FieldValue, type DocumentData, type Firestore } from 'firebase-admin/firestore'

import { writeAudit } from '../../infrastructure/audit/audit.js'
import { paidAmountOf } from '../payments/invoicePayments.js'
import { deleteMediaFiles } from '../orgPosts/orgPosts.media.js'
import { parentToRestore } from './childArchive.js'
import { COLLECTIONS, pickStoredProfileName } from './children.service.js'
import { forgetPastCentre } from './parentHistory.service.js'

export const MAX_DELETE_AT_ONCE = 50

const OWED = ['pending', 'upcoming', 'overdue']
/** Records of the centre about one child, found by their `childId`. */
const CHILD_RECORDS = ['attendance', 'aiReports', 'childBillingProfiles'] as const

export type NotDeletedReason = 'not_found' | 'not_archived' | 'debt'

export interface DeleteResult {
  deleted: string[]
  notDeleted: Array<{ childId: string; reason: NotDeletedReason; debt?: number }>
}

const round2 = (n: number) => Math.round(n * 100) / 100

async function owedBy(db: Firestore, orgId: string, childId: string): Promise<number> {
  const snap = await db
    .collection(`organizations/${orgId}/invoices`)
    .where('childId', '==', childId)
    .get()
  let owed = 0
  for (const d of snap.docs) {
    const i = d.data()
    if (OWED.includes(String(i.status))) {
      owed += Math.max(0, Number(i.amount) - paidAmountOf(i as never))
    }
  }
  return round2(owed)
}

/** Charges keep the name of whom they were for; they no longer point to a record. */
async function keepMoneyRecords(db: Firestore, orgId: string, childId: string, name: string) {
  const snap = await db
    .collection(`organizations/${orgId}/invoices`)
    .where('childId', '==', childId)
    .get()
  for (const d of snap.docs) {
    await d.ref.update({
      ...(d.data().childName ? {} : { childName: name }),
      childDeleted: true,
    })
  }
}

/** Private posts about the child: gone for every reader, their photos removed. */
async function deletePostsAbout(db: Firestore, orgId: string, childId: string) {
  const snap = await db
    .collection(`organizations/${orgId}/posts`)
    .where('type', '==', 'child_update')
    .get()
  const now = new Date()
  for (const d of snap.docs) {
    const data = d.data()
    if (data.audience?.childId !== childId || data.deletedAt) continue
    await d.ref.update({ deletedAt: now, updatedAt: now })
    const mediaIds = ((data.media as Array<{ id: string }> | undefined) ?? []).map((m) => m.id)
    for (const id of mediaIds) {
      await db
        .doc(`organizations/${orgId}/postMedia/${id}`)
        .update({ deletedAt: now })
        .catch(() => undefined)
    }
    await deleteMediaFiles(orgId, mediaIds)
  }
}

/** Profile fields only a centre fills in (the parent's app never shows or writes them). */
const CENTRE_PROFILE_FIELDS = [
  'primaryConcern',
  'developmentalNotes',
  'communicationLevel',
  'therapyGoals',
  'contraindications',
  'importantNotes',
  'internalCode',
] as const

/** Homework the parent did is part of their own record; the rest the centre takes back. */
const taskWasDone = (t: DocumentData) =>
  t.status === 'completed' || !!t.completedAt || !!t.submittedAt

/** What this centre wrote on the child's own record `children/{id}`. */
async function forgetOnChildRecord(
  db: Firestore,
  orgId: string,
  childId: string,
  orgRecord: DocumentData
) {
  const ref = db.doc(`${COLLECTIONS.CHILDREN}/${childId}`)
  const snap = await ref.get()
  const own = snap.exists ? snap.data() : undefined

  const everHadParent = !!(parentToRestore(orgRecord) ?? orgRecord.parentUserId)
  // A parent's account doubles as their child in the app: such a record is never the centre's.
  const isParentAccount = (await db.doc(`users/${childId}`).get()).exists
  if (own && own.orgId === orgId && !everHadParent && !isParentAccount) {
    await db.recursiveDelete(ref)
    return
  }

  const notes = await db
    .collection(`${COLLECTIONS.CHILDREN}/${childId}/specialistNotes`)
    .where('orgId', '==', orgId)
    .get()
  for (const d of notes.docs) await d.ref.delete()

  const tasks = await db.collection(COLLECTIONS.CHILD_TASKS(childId)).get()
  const ourStaff = new Map<string, boolean>()
  const isOurs = async (uid: unknown) => {
    if (typeof uid !== 'string' || !uid) return false
    if (!ourStaff.has(uid)) {
      ourStaff.set(uid, (await db.doc(`organizations/${orgId}/members/${uid}`).get()).exists)
    }
    return ourStaff.get(uid)!
  }
  for (const d of tasks.docs) {
    const t = d.data()
    if (!taskWasDone(t) && (await isOurs(t.createdBy))) await d.ref.delete()
  }

  if (own) {
    const present = CENTRE_PROFILE_FIELDS.filter((f) => own[f] !== undefined)
    if (present.length > 0) {
      await ref.update(Object.fromEntries(present.map((f) => [f, FieldValue.delete()])))
    }
  }
}

export async function deleteArchivedChildren(
  db: Firestore,
  orgId: string,
  childIds: string[],
  branchScope: string | null,
  actorUid: string
): Promise<DeleteResult> {
  const result: DeleteResult = { deleted: [], notDeleted: [] }

  for (const childId of [...new Set(childIds)]) {
    const ref = db.doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${childId}`)
    const snap = await ref.get()
    const data = snap.data()
    if (!snap.exists || !data || (branchScope && (data.branchId ?? null) !== branchScope)) {
      result.notDeleted.push({ childId, reason: 'not_found' })
      continue
    }
    if (data.assigned !== false) {
      result.notDeleted.push({ childId, reason: 'not_archived' })
      continue
    }
    const debt = await owedBy(db, orgId, childId)
    if (debt > 0) {
      result.notDeleted.push({ childId, reason: 'debt', debt })
      continue
    }

    const name = pickStoredProfileName(data) ?? String(data.name ?? '')
    await keepMoneyRecords(db, orgId, childId, name)
    for (const collection of CHILD_RECORDS) {
      const records = await db
        .collection(`organizations/${orgId}/${collection}`)
        .where('childId', '==', childId)
        .get()
      for (const d of records.docs) await d.ref.delete()
    }
    await deletePostsAbout(db, orgId, childId)
    const parentUid = parentToRestore(data) ?? data.parentUserId
    if (typeof parentUid === 'string' && parentUid) {
      await forgetPastCentre(db, parentUid, orgId, childId)
    }
    await forgetOnChildRecord(db, orgId, childId, data)
    await db.recursiveDelete(ref)

    writeAudit({
      db,
      orgId,
      entityType: 'child',
      entityId: childId,
      action: 'child.deleted',
      actorId: actorUid,
      actorRole: 'org_admin',
      // No name: the point of deleting is that the centre no longer keeps it.
      after: { from: 'archive' },
    })
    result.deleted.push(childId)
  }
  return result
}
