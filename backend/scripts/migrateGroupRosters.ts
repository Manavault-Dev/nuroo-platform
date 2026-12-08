/**
 * One-time: put every group that still keeps families (`parents/{uid}` with `childIds`, or a
 * `childIds` list on the group) onto its roster of children (`roster/{childId}`).
 *
 * Nothing depends on it: the server reads both, and moves a group at its first change. This
 * makes all groups the same, so the old shape can be dropped later. No child is left out; a
 * child already on the roster stays as it is. Safe to run again.
 *
 * The dry run prints counts only.
 *
 * Usage:
 *   npx tsx scripts/migrateGroupRosters.ts            # dry run (default)
 *   npx tsx scripts/migrateGroupRosters.ts --apply    # write
 */
import { initializeFirebaseAdmin, getFirestore } from '../src/infrastructure/database/firebase.js'
import { moveToRoster } from '../src/domains/groups/groupRoster.js'

const apply = process.argv.includes('--apply')

async function main() {
  initializeFirebaseAdmin()
  const db = getFirestore()
  const orgs = await db.collection('organizations').select().get()

  let groups = 0
  let families = 0
  let children = 0
  const seen = new Set<string>()

  for (const org of orgs.docs) {
    const members = await db.collection(`organizations/${org.id}/members`).select().get()
    for (const m of members.docs) {
      const owned = await db
        .collection(`specialists/${m.id}/groups`)
        .where('orgId', '==', org.id)
        .get()
      for (const g of owned.docs) {
        const key = `${m.id}/${g.id}`
        if (seen.has(key)) continue
        seen.add(key)
        const old = await db.collection(`specialists/${m.id}/groups/${g.id}/parents`).get()
        const listed = Array.isArray(g.data().childIds) ? (g.data().childIds as unknown[]) : []
        if (old.empty && listed.length === 0) continue
        const ids = new Set<string>()
        for (const f of old.docs) {
          for (const id of (f.data().childIds as unknown[] | undefined) ?? []) {
            if (typeof id === 'string' && id) ids.add(id)
          }
        }
        for (const id of listed) if (typeof id === 'string' && id) ids.add(id)
        groups++
        families += old.size
        children += ids.size
        if (apply) await moveToRoster(db, m.id, g.id)
      }
    }
  }

  console.log(apply ? 'APPLIED' : 'DRY RUN (nothing written; add --apply to write)')
  console.log({ groupsToMove: groups, familyRecords: families, children })
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  }
)
