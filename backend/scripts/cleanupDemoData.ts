/**
 * Data cleanup: remove what the old demo seed (`POST /orgs/:orgId/demo/seed`, since removed)
 * left in organizations — three demo parents, their demo children, demo tasks and a demo
 * group per run, all marked `isDemo: true`. It is exactly what that seed's own "delete demo"
 * did, plus what it missed: the children's sub-records, their attendance, the group's
 * children and parents, and the demo children still listed in other groups.
 *
 * Never touched:
 * - a demo child with money on it (an invoice, a payment, a billing profile or a monthly fee):
 *   it is reported, and the organization decides;
 * - a demo parent still linked to such a child;
 * - anything not marked `isDemo`.
 *
 * The dry run prints counts and organization ids only. On --apply it first writes everything
 * it is about to delete to scripts/output/cleanupDemoData-<time>.json (git-ignored), so it can
 * be put back.
 *
 * Usage:
 *   npx tsx scripts/cleanupDemoData.ts                  # dry run (default), every organization
 *   npx tsx scripts/cleanupDemoData.ts --org <orgId>    # one organization only
 *   npx tsx scripts/cleanupDemoData.ts --apply          # actually delete
 */
import fs from 'node:fs'
import type { DocumentReference, Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import {
  initializeFirebaseAdmin,
  getAuth,
  getFirestore,
} from '../src/infrastructure/database/firebase.js'

/** The accounts the seed created (see dist/domains/system/demoSeed.routes.js). */
const DEMO_EMAILS = [1, 2, 3].map((n) => `demo.parent${n}@demo.nuroo.app`)
const MONEY = ['invoices', 'payments', 'childBillingProfiles', 'monthlyFees'] as const
const IN_LIMIT = 30

const parts = (path: string) => path.split('/')
/** `organizations/{org}/{name}/{id}` → org, else null. */
const orgOf = (path: string, name: string) => {
  const p = parts(path)
  return p.length === 4 && p[0] === 'organizations' && p[2] === name ? p[1] : null
}
const chunks = <T>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / IN_LIMIT) }, (_, i) =>
    list.slice(i * IN_LIMIT, (i + 1) * IN_LIMIT)
  )

/** Ids of the children (of `ids`) that some record in this collection points to. */
async function referenced(db: Firestore, orgId: string, name: string, ids: string[]) {
  const found = new Map<string, number>()
  for (const part of chunks(ids)) {
    const snap = await db
      .collection(`organizations/${orgId}/${name}`)
      .where('childId', 'in', part)
      .select('childId')
      .get()
    for (const d of snap.docs) {
      const id = String(d.data().childId)
      found.set(id, (found.get(id) ?? 0) + 1)
    }
  }
  return found
}

/** A document with everything under it, for the backup. */
async function dump(ref: DocumentReference): Promise<Record<string, unknown>> {
  const snap = await ref.get()
  const out: Record<string, unknown> = { path: ref.path, data: snap.exists ? snap.data() : null }
  const subs: Record<string, unknown[]> = {}
  for (const col of await ref.listCollections()) {
    subs[col.id] = await Promise.all((await col.listDocuments()).map(dump))
  }
  if (Object.keys(subs).length) out.subcollections = subs
  return out
}

async function countUnder(ref: DocumentReference): Promise<number> {
  let n = 0
  for (const col of await ref.listCollections()) {
    for (const doc of await col.listDocuments()) n += 1 + (await countUnder(doc))
  }
  return n
}

interface OrgPlan {
  orgId: string
  children: string[]
  keptForMoney: string[]
  subRecords: number
  attendance: QueryDocumentSnapshot[]
  rootChildren: string[]
  orgParents: string[]
  contentTasks: string[]
  demoGroups: string[]
  groupsToTrim: { path: string; childIds: string[] }[]
}

async function main() {
  const app = initializeFirebaseAdmin()
  if (!app) throw new Error('Firebase Admin is not configured')
  const db = getFirestore()
  const auth = getAuth()
  const apply = process.argv.includes('--apply')
  const only = process.argv.includes('--org')
    ? process.argv[process.argv.indexOf('--org') + 1]
    : null

  const [orgChildSnap, rootChildSnap, parentSnap, taskSnap, groupSnap, userSnap] =
    await Promise.all([
      db.collectionGroup('children').select('isDemo', 'parentUserId').get(),
      db.collection('children').where('isDemo', '==', true).select('orgId').get(),
      db.collectionGroup('parents').select('isDemo').get(),
      db.collectionGroup('contentTasks').select('isDemo').get(),
      db.collectionGroup('groups').select('isDemo', 'orgId', 'childIds').get(),
      db.collection('users').where('isDemo', '==', true).select().get(),
    ])

  const plans = new Map<string, OrgPlan>()
  const plan = (orgId: string) => {
    let p = plans.get(orgId)
    if (!p) {
      p = {
        orgId,
        children: [],
        keptForMoney: [],
        subRecords: 0,
        attendance: [],
        rootChildren: [],
        orgParents: [],
        contentTasks: [],
        demoGroups: [],
        groupsToTrim: [],
      }
      plans.set(orgId, p)
    }
    return p
  }
  const parentOfChild = new Map<string, string>()

  for (const d of orgChildSnap.docs) {
    const orgId = orgOf(d.ref.path, 'children')
    if (!orgId || d.data().isDemo !== true) continue
    plan(orgId).children.push(d.id)
    if (typeof d.data().parentUserId === 'string') parentOfChild.set(d.id, d.data().parentUserId)
  }
  for (const d of rootChildSnap.docs) {
    const orgId = d.data().orgId
    if (typeof orgId === 'string' && orgId) plan(orgId).rootChildren.push(d.id)
  }
  for (const d of parentSnap.docs) {
    const p = parts(d.ref.path) // orgParents/{org}/parents/{uid}
    if (p.length === 4 && p[0] === 'orgParents' && d.data().isDemo === true) {
      plan(p[1]).orgParents.push(d.id)
    }
  }
  for (const d of taskSnap.docs) {
    const orgId = orgOf(d.ref.path, 'contentTasks')
    if (orgId && d.data().isDemo === true) plan(orgId).contentTasks.push(d.id)
  }
  for (const d of groupSnap.docs) {
    const p = parts(d.ref.path) // specialists/{uid}/groups/{id}
    const orgId = d.data().orgId
    if (p.length !== 4 || p[0] !== 'specialists' || typeof orgId !== 'string') continue
    if (d.data().isDemo === true) plan(orgId).demoGroups.push(d.ref.path)
  }

  for (const [orgId, p] of plans) {
    if (only && orgId !== only) {
      plans.delete(orgId)
      continue
    }
    const ids = [...new Set([...p.children, ...p.rootChildren])]
    const money = new Set<string>()
    for (const name of MONEY) {
      for (const id of (await referenced(db, orgId, name, ids)).keys()) money.add(id)
    }
    p.keptForMoney = ids.filter((id) => money.has(id))
    p.children = p.children.filter((id) => !money.has(id))
    p.rootChildren = p.rootChildren.filter((id) => !money.has(id))
    const going = new Set([...p.children, ...p.rootChildren])
    for (const id of p.children) {
      p.subRecords += await countUnder(db.doc(`organizations/${orgId}/children/${id}`))
    }
    for (const part of chunks([...going])) {
      const snap = await db
        .collection(`organizations/${orgId}/attendance`)
        .where('childId', 'in', part)
        .select()
        .get()
      p.attendance.push(...snap.docs)
    }
    // A demo parent stays while a demo child with money still points to them.
    const keptParents = new Set(p.keptForMoney.map((id) => parentOfChild.get(id)).filter(Boolean))
    p.orgParents = p.orgParents.filter((uid) => !keptParents.has(uid))
    // Other (real) groups of the organization that still list a demo child.
    for (const d of groupSnap.docs) {
      const { isDemo, childIds } = d.data()
      // A specialist's group names its organization; an organization's group sits under it.
      const groupOrg = d.data().orgId ?? orgOf(d.ref.path, 'groups')
      if (groupOrg !== orgId || isDemo === true || !Array.isArray(childIds)) continue
      const left = childIds.filter((id: unknown) => !going.has(String(id)))
      if (left.length !== childIds.length) p.groupsToTrim.push({ path: d.ref.path, childIds: left })
    }
  }

  // Demo parents: their users doc and Auth account go once no kept child points to them.
  const keptEverywhere = new Set(
    [...plans.values()].flatMap((p) => p.keptForMoney.map((id) => parentOfChild.get(id)))
  )
  const demoUsers = only
    ? []
    : userSnap.docs.map((d) => d.id).filter((uid) => !keptEverywhere.has(uid))
  const demoAccounts = only
    ? []
    : (
        await Promise.all(DEMO_EMAILS.map((email) => auth.getUserByEmail(email).catch(() => null)))
      ).filter((u): u is NonNullable<typeof u> => !!u && !keptEverywhere.has(u.uid))

  // ── report: counts and organization ids only ──
  const rows = [...plans.values()].sort((a, b) => b.children.length - a.children.length)
  const sum = (f: (p: OrgPlan) => number) => rows.reduce((s, p) => s + f(p), 0)
  console.log(apply ? '\nAPPLY — deleting:' : '\nDRY RUN — nothing is changed. Would delete:')
  console.log(
    rows.map((p) => ({
      org: p.orgId,
      children: p.children.length,
      rootChildren: p.rootChildren.length,
      subRecords: p.subRecords,
      attendance: p.attendance.length,
      parents: p.orgParents.length,
      tasks: p.contentTasks.length,
      demoGroups: p.demoGroups.length,
      groupsTrimmed: p.groupsToTrim.length,
      keptForMoney: p.keptForMoney.length,
    }))
  )
  console.log({
    organizations: rows.length,
    children: sum((p) => p.children.length),
    rootChildren: sum((p) => p.rootChildren.length),
    childSubRecords: sum((p) => p.subRecords),
    attendance: sum((p) => p.attendance.length),
    orgParents: sum((p) => p.orgParents.length),
    contentTasks: sum((p) => p.contentTasks.length),
    demoGroups: sum((p) => p.demoGroups.length),
    realGroupsTrimmed: sum((p) => p.groupsToTrim.length),
    keptForMoney: sum((p) => p.keptForMoney.length),
    demoUserDocs: demoUsers.length,
    demoAuthAccounts: demoAccounts.length,
    demoAccountsEverSignedIn: demoAccounts.filter((u) => !!u.metadata.lastSignInTime).length,
  })
  if (!apply) {
    console.log('\nRun again with --apply to delete. A backup is written first.')
    return
  }

  // ── backup, then delete ──
  const refs: DocumentReference[] = []
  for (const p of rows) {
    refs.push(
      ...p.children.map((id) => db.doc(`organizations/${p.orgId}/children/${id}`)),
      ...p.rootChildren.map((id) => db.doc(`children/${id}`)),
      ...p.attendance.map((d) => d.ref),
      ...p.orgParents.map((uid) => db.doc(`orgParents/${p.orgId}/parents/${uid}`)),
      ...p.contentTasks.map((id) => db.doc(`organizations/${p.orgId}/contentTasks/${id}`)),
      ...p.demoGroups.map((path) => db.doc(path))
    )
  }
  refs.push(...demoUsers.map((uid) => db.doc(`users/${uid}`)))
  const backup = {
    at: new Date().toISOString(),
    documents: await Promise.all(refs.map(dump)),
    trimmedGroups: await Promise.all(
      rows
        .flatMap((p) => p.groupsToTrim)
        .map(async (g) => ({
          path: g.path,
          childIdsBefore: (await db.doc(g.path).get()).data()?.childIds ?? null,
        }))
    ),
    authAccounts: demoAccounts.map((u) => ({ uid: u.uid, email: u.email })),
  }
  fs.mkdirSync('scripts/output', { recursive: true })
  const file = `scripts/output/cleanupDemoData-${Date.now()}.json`
  fs.writeFileSync(file, JSON.stringify(backup, null, 1))
  console.log(`Backup: ${file}`)

  for (const ref of refs) await db.recursiveDelete(ref)
  for (const g of rows.flatMap((p) => p.groupsToTrim)) {
    await db.doc(g.path).update({ childIds: g.childIds })
  }
  for (const u of demoAccounts) await auth.deleteUser(u.uid)
  console.log(
    `Deleted ${refs.length} documents (with everything under them), trimmed ${backup.trimmedGroups.length} groups, deleted ${demoAccounts.length} demo accounts.`
  )
}

main()
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
