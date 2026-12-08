/**
 * Data fix: in an organization with exactly ONE branch, give that branch to every record that
 * has none (children, invoices, payments, expenses, recurring expenses, leads, cohorts, bookings).
 * Records that already name a branch are never touched, and neither are team members: a member
 * with a branch is limited to it, so setting one would take access away from an administrator.
 *
 * On --apply it writes the paths it changed to scripts/output/assignSoleBranch-<time>.json, so
 * the change can be undone (set branchId back to null on those paths).
 *
 * Usage:
 *   npx tsx scripts/assignSoleBranch.ts                  # dry run (default), every organization
 *   npx tsx scripts/assignSoleBranch.ts --org <orgId>    # one organization only
 *   npx tsx scripts/assignSoleBranch.ts --apply          # actually write
 */
import fs from 'node:fs'
import { initializeFirebaseAdmin, getFirestore } from '../src/infrastructure/database/firebase.js'

const COLLECTIONS = [
  'children',
  'invoices',
  'payments',
  'expenses',
  'recurringExpenses',
  'leads',
  'cohorts',
  'bookings',
] as const

const hasNoBranch = (data: FirebaseFirestore.DocumentData) =>
  data.branchId === undefined || data.branchId === null || data.branchId === ''

async function main() {
  const app = initializeFirebaseAdmin()
  if (!app) throw new Error('Firebase Admin is not configured')
  const db = getFirestore()
  const apply = process.argv.includes('--apply')
  const only = process.argv.includes('--org')
    ? process.argv[process.argv.indexOf('--org') + 1]
    : null

  console.log(`\nProject: ${app.options.projectId ?? '(default)'}`)
  console.log(apply ? 'APPLYING (real writes)\n' : 'DRY RUN (pass --apply to write)\n')

  const orgs = only
    ? [await db.doc(`organizations/${only}`).get()].filter((d) => d.exists)
    : (await db.collection('organizations').get()).docs

  const changed: string[] = []
  let orgsWithOne = 0

  for (const org of orgs) {
    const branches = await db.collection(`organizations/${org.id}/branches`).get()
    if (branches.size !== 1) continue
    orgsWithOne++
    const branchId = branches.docs[0].id
    const name = (org.data()?.name as string | undefined) ?? org.id
    const counts: string[] = []

    for (const col of COLLECTIONS) {
      const snap = await db.collection(`organizations/${org.id}/${col}`).get()
      const todo = snap.docs.filter((d) => hasNoBranch(d.data()))
      if (todo.length > 0) counts.push(`${col} ${todo.length}/${snap.size}`)
      if (!apply) continue
      for (let i = 0; i < todo.length; i += 400) {
        const batch = db.batch()
        for (const doc of todo.slice(i, i + 400)) {
          batch.update(doc.ref, { branchId })
          changed.push(doc.ref.path)
        }
        await batch.commit()
      }
    }
    console.log(
      `${name} (${org.id}) -> branch ${branchId}: ${counts.join(', ') || 'nothing to do'}`
    )
  }

  console.log(`\nOrganizations with exactly one branch: ${orgsWithOne}`)
  if (apply) {
    fs.mkdirSync('scripts/output', { recursive: true })
    const file = `scripts/output/assignSoleBranch-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
    fs.writeFileSync(file, JSON.stringify(changed, null, 2))
    console.log(`Records changed: ${changed.length} (paths saved to ${file})`)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
