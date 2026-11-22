/**
 * Grants platform-admin access to one user: the `platform_admin` custom claim
 * the backend checks (requirePlatformAdmin) AND `users/{uid}.platformRole`
 * that the web admin pages and sidebar check. Existing custom claims are kept.
 *
 * Dry run by default — nothing is written without --apply.
 *
 * Usage:
 *   npx tsx scripts/grantPlatformAdmin.ts <email>            # dry run
 *   npx tsx scripts/grantPlatformAdmin.ts <email> --apply    # write
 *
 * The user must sign out and in again (or refresh the ID token) afterwards.
 */

import {
  getAuth,
  getFirestore,
  initializeFirebaseAdmin,
} from '../src/infrastructure/database/firebase.js'

async function main() {
  const email = process.argv[2]
  const apply = process.argv.includes('--apply')

  if (!email || email.startsWith('--')) {
    console.error('Usage: npx tsx scripts/grantPlatformAdmin.ts <email> [--apply]')
    process.exit(1)
  }

  initializeFirebaseAdmin()
  const auth = getAuth()
  const db = getFirestore()

  const user = await auth.getUserByEmail(email)
  const claims = { ...(user.customClaims ?? {}) }
  console.log(`User: ${user.uid} (${user.email})`)
  console.log(`Current claims: ${JSON.stringify(claims)}`)

  if (claims.platform_admin === true) {
    console.log('Claim platform_admin is already set.')
  }

  if (!apply) {
    console.log('\nDry run — pass --apply to grant platform_admin and users/{uid}.platformRole.')
    return
  }

  await auth.setCustomUserClaims(user.uid, { ...claims, platform_admin: true })
  await db.doc(`users/${user.uid}`).set({ platformRole: 'platform_admin' }, { merge: true })

  console.log('\nGranted. Sign out and sign in again so the new token carries the claim.')
}

main().catch((error: unknown) => {
  console.error('Error:', error instanceof Error ? error.message : error)
  process.exit(1)
})
