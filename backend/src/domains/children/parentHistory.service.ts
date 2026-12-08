/**
 * The centres a parent's children left, and the history of each child there (see
 * parentHistory.ts). The parent's list of past centres is kept in `users/{uid}/pastCentres`,
 * which only the server writes; every read checks the child's record again.
 */
import admin from 'firebase-admin'
import type { Firestore } from 'firebase-admin/firestore'

import { docToInvoice } from '../payments/invoice.service.js'
import { paidAmountOf } from '../payments/invoicePayments.js'
import { archiveStateOf, type ShownReason } from './childArchive.js'
import { COLLECTIONS } from './children.service.js'
import {
  attendanceByMonth,
  formerParentOf,
  joinedOnOf,
  paymentSummary,
  type AttendanceMonth,
  type HistoryCharge,
} from './parentHistory.js'

const PAST = (uid: string) => `users/${uid}/pastCentres`

/** The child went to the archive: the centre stays in the parent's past centres. */
export async function recordPastCentre(
  db: Firestore,
  parentUid: string,
  orgId: string,
  childId: string
): Promise<void> {
  await db.doc(`${PAST(parentUid)}/${orgId}`).set(
    {
      orgId,
      childIds: admin.firestore.FieldValue.arrayUnion(childId),
      updatedAt: admin.firestore.Timestamp.now(),
    },
    { merge: true }
  )
}

/** The child is back at the centre: it is no longer part of the past. */
export async function forgetPastCentre(
  db: Firestore,
  parentUid: string,
  orgId: string,
  childId: string
): Promise<void> {
  const ref = db.doc(`${PAST(parentUid)}/${orgId}`)
  const snap = await ref.get()
  if (!snap.exists) return
  const left = ((snap.data()?.childIds as string[] | undefined) ?? []).filter(
    (id) => id !== childId
  )
  if (left.length === 0) await ref.delete()
  else await ref.update({ childIds: left, updatedAt: admin.firestore.Timestamp.now() })
}

export interface PastChild {
  childId: string
  name: string
  reason: ShownReason
  joinedOn: string | null
  leftOn: string | null
}

export interface PastCentre {
  orgId: string
  orgName: string
  children: PastChild[]
}

const nameOf = (data: Record<string, unknown>) =>
  String(data.childName || data.name || '').trim() || '—'

/** The centres the parent's children left, the most recent first. */
export async function listParentHistory(db: Firestore, parentUid: string): Promise<PastCentre[]> {
  const past = await db.collection(PAST(parentUid)).get()
  const centres: PastCentre[] = []
  for (const doc of past.docs) {
    const orgId = doc.id
    const ids = ((doc.data().childIds as string[] | undefined) ?? []).slice(0, 50)
    if (ids.length === 0) continue
    const [org, ...snaps] = await db.getAll(
      db.doc(`organizations/${orgId}`),
      ...ids.map((id) => db.doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${id}`))
    )
    const children: PastChild[] = []
    for (const snap of snaps) {
      const data = snap.data()
      // the record decides: only the parent the child had when it left
      if (!snap.exists || !data || formerParentOf(data) !== parentUid) continue
      const state = archiveStateOf(data)
      children.push({
        childId: snap.id,
        name: nameOf(data),
        reason: state?.reason ?? 'unknown',
        joinedOn: joinedOnOf(data),
        leftOn: state?.leftOn ?? null,
      })
    }
    if (children.length === 0) continue
    centres.push({
      orgId,
      orgName: String(org.data()?.name ?? '').trim() || '—',
      children: children.sort((a, b) => (b.leftOn ?? '').localeCompare(a.leftOn ?? '')),
    })
  }
  const latest = (c: PastCentre) => c.children[0]?.leftOn ?? ''
  return centres.sort((a, b) => latest(b).localeCompare(latest(a)))
}

export interface PastNote {
  id: string
  specialistName: string
  text: string
  createdAt: string | null
}

export interface ChildHistory {
  child: PastChild & { orgId: string; orgName: string }
  notes: PastNote[]
  attendance: { total: Omit<AttendanceMonth, 'month'>; months: AttendanceMonth[] }
  payments: ReturnType<typeof paymentSummary>
}

/** The child's time at the centre, or null when the parent may not read it. */
export async function childHistory(
  db: Firestore,
  parentUid: string,
  orgId: string,
  childId: string
): Promise<ChildHistory | null> {
  const [org, snap] = await db.getAll(
    db.doc(`organizations/${orgId}`),
    db.doc(`${COLLECTIONS.ORG_CHILDREN(orgId)}/${childId}`)
  )
  const data = snap.data()
  if (!snap.exists || !data || formerParentOf(data) !== parentUid) return null
  const state = archiveStateOf(data)
  const leftOn = state?.leftOn ?? null

  const [notesSnap, invoicesSnap, attendanceSnap] = await Promise.all([
    db.collection(`${COLLECTIONS.CHILDREN}/${childId}/specialistNotes`).get(),
    db.collection(`organizations/${orgId}/invoices`).where('childId', '==', childId).get(),
    db.collection(`organizations/${orgId}/attendance`).where('childId', '==', childId).get(),
  ])

  const notes: PastNote[] = notesSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown> & { id: string })
    // what the specialists wrote for the parent, at this centre
    .filter((n) => n.visibleToParent !== false && (!n.orgId || n.orgId === orgId))
    .map((n) => ({
      id: n.id,
      specialistName: String(n.specialistName || '').trim() || '—',
      text: String(n.text || n.content || ''),
      createdAt:
        (n.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString() ?? null,
    }))
    .filter((n) => n.text)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))

  const charges: HistoryCharge[] = invoicesSnap.docs.map((d) => {
    const i = docToInvoice(d)
    return {
      id: i.id,
      description: i.description,
      periodStart: i.periodStart ?? null,
      dueDate: i.dueDate,
      amount: i.amount,
      paid: paidAmountOf(i),
      status: i.status,
      currency: i.currency,
    }
  })

  const days = attendanceSnap.docs.map((d) => d.data() as { date: string; status: string })

  return {
    child: {
      childId,
      orgId,
      orgName: String(org.data()?.name ?? '').trim() || '—',
      name: nameOf(data),
      reason: state?.reason ?? 'unknown',
      joinedOn: joinedOnOf(data),
      leftOn,
    },
    notes,
    attendance: attendanceByMonth(
      days.filter((d) => typeof d.date === 'string'),
      leftOn
    ),
    payments: paymentSummary(charges),
  }
}
