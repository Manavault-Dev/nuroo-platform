import { FieldValue, type Firestore } from 'firebase-admin/firestore'

import { toDate } from './metricsLoader.js'
import {
  CURRENCIES,
  METHODS,
  finikEntry,
  type Currency,
  type RevenueEntry,
  type RevenueInput,
  type RevenueMethod,
} from './revenue.js'

/** Entries the platform admin wrote by hand. Server-only (see firestore.rules). */
export const REVENUE_COLLECTION = 'platformRevenue'

export interface OrgOption {
  id: string
  name: string
}

function manualEntry(id: string, d: Record<string, unknown>): RevenueEntry | null {
  if (d.deleted === true) return null
  if (
    !CURRENCIES.includes(d.currency as Currency) ||
    !METHODS.includes(d.method as RevenueMethod)
  ) {
    return null
  }
  return {
    id,
    source: 'manual',
    orgId: typeof d.orgId === 'string' ? d.orgId : null,
    orgName: String(d.orgName ?? ''),
    amount: Number(d.amount) || 0,
    currency: d.currency as Currency,
    receivedOn: String(d.receivedOn),
    periodStart: String(d.periodStart),
    months: Number(d.months) || 1,
    method: d.method as RevenueMethod,
    note: String(d.note ?? ''),
    createdAt: toDate(d.createdAt)?.toISOString() ?? null,
  }
}

/** Organizations an entry can be tied to, by name; unclaimed listings are left out. */
export async function loadOrgOptions(db: Firestore): Promise<OrgOption[]> {
  const snap = await db.collection('organizations').select('name', 'status').get()
  return snap.docs
    .filter((d) => d.data().status !== 'unclaimed')
    .map((d) => ({ id: d.id, name: String(d.data().name ?? d.id) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The whole ledger: hand-written entries plus completed Finik payments. */
export async function loadRevenueEntries(
  db: Firestore,
  orgs: OrgOption[]
): Promise<RevenueEntry[]> {
  const names = new Map(orgs.map((o) => [o.id, o.name]))
  const nameOf = (orgId: string) => names.get(orgId) ?? orgId
  const [manualSnap, finikSnap] = await Promise.all([
    db.collection(REVENUE_COLLECTION).get(),
    db.collection('payments').where('status', '==', 'completed').get(),
  ])
  const entries: RevenueEntry[] = []
  for (const d of manualSnap.docs) {
    const e = manualEntry(d.id, d.data())
    if (e) entries.push({ ...e, orgName: e.orgId ? (names.get(e.orgId) ?? e.orgName) : e.orgName })
  }
  for (const d of finikSnap.docs) {
    const e = finikEntry(d.id, d.data(), nameOf, toDate)
    if (e) entries.push(e)
  }
  return entries
}

/** Stores the organization's name next to its id, so a renamed or deleted one still reads. */
function withName(input: RevenueInput, orgs: OrgOption[]): RevenueInput {
  if (!input.orgId) return input
  return { ...input, orgName: orgs.find((o) => o.id === input.orgId)?.name ?? input.orgName }
}

export async function createRevenueEntry(
  db: Firestore,
  input: RevenueInput,
  orgs: OrgOption[],
  uid: string
): Promise<string> {
  const ref = await db.collection(REVENUE_COLLECTION).add({
    ...withName(input, orgs),
    deleted: false,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: uid,
  })
  return ref.id
}

/** Returns false when there is no such hand-written entry. */
export async function updateRevenueEntry(
  db: Firestore,
  id: string,
  input: RevenueInput,
  orgs: OrgOption[],
  uid: string
): Promise<boolean> {
  const ref = db.collection(REVENUE_COLLECTION).doc(id)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.deleted === true) return false
  await ref.update({
    ...withName(input, orgs),
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: uid,
  })
  return true
}

/** Hides an entry from every report but keeps it, with who removed it and when. */
export async function deleteRevenueEntry(db: Firestore, id: string, uid: string): Promise<boolean> {
  const ref = db.collection(REVENUE_COLLECTION).doc(id)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.deleted === true) return false
  await ref.update({ deleted: true, deletedAt: FieldValue.serverTimestamp(), deletedBy: uid })
  return true
}
