/**
 * One-time: give parents the history of the centres their children left before the archive
 * existed. A child the centre "removed" then (`assigned: false`, `removedAt`) is in the archive
 * now; its parent gets that centre in `users/{uid}/pastCentres`, as archiving does today.
 *
 * Adds only; never deletes. Demo children and children whose parent left on their own are
 * skipped. Safe to run again.
 *
 * The dry run prints counts only.
 *
 * Usage:
 *   npx tsx scripts/backfillParentHistory.ts            # dry run (default)
 *   npx tsx scripts/backfillParentHistory.ts --apply    # write
 */
import { initializeFirebaseAdmin, getFirestore } from '../src/infrastructure/database/firebase.js'
import { formerParentOf } from '../src/domains/children/parentHistory.js'
import { recordPastCentre } from '../src/domains/children/parentHistory.service.js'

const apply = process.argv.includes('--apply')

async function main() {
  initializeFirebaseAdmin()
  const db = getFirestore()
  const orgs = await db.collection('organizations').select().get()

  let children = 0
  let organizations = 0
  let missingAccount = 0
  const parents = new Set<string>()

  for (const org of orgs.docs) {
    const snap = await db
      .collection(`organizations/${org.id}/children`)
      .where('assigned', '==', false)
      .get()
    let here = 0
    for (const doc of snap.docs) {
      const data = doc.data()
      if (data.isDemo === true) continue
      const parentUid = formerParentOf(data)
      if (!parentUid) continue
      if (!(await db.doc(`users/${parentUid}`).get()).exists) {
        missingAccount++
        continue
      }
      if (apply) await recordPastCentre(db, parentUid, org.id, doc.id)
      parents.add(parentUid)
      children++
      here++
    }
    if (here > 0) organizations++
  }

  console.log(apply ? 'APPLIED' : 'DRY RUN (nothing written; add --apply to write)')
  console.log({
    children,
    parents: parents.size,
    organizations,
    skippedNoAccount: missingAccount,
  })
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err)
    process.exit(1)
  }
)
