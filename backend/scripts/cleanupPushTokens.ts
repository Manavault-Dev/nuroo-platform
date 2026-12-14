/**
 * One-time, to run before the server that reads every device is released.
 *
 * Until then only `pushToken` was sent to, so old entries in `pushTokens` were harmless:
 * signing out never removed them. This removes
 *   1. an address saved under several accounts, from all but the latest one;
 *   2. an entry that is not the account's current address and was not renewed for 30 days.
 * A device still in use registers again the next time the app is opened.
 *
 * The dry run prints counts only.
 *
 * Usage:
 *   npx tsx scripts/cleanupPushTokens.ts            # dry run (default)
 *   npx tsx scripts/cleanupPushTokens.ts --apply    # write
 */
import { initializeFirebaseAdmin, getFirestore } from '../src/infrastructure/database/firebase.js'
import { removeDeviceToken } from '../src/modules/notifications/deviceTokens.js'

const apply = process.argv.includes('--apply')
const OLD_MS = 30 * 24 * 60 * 60 * 1000

interface Saved {
  userId: string
  token: string
  renewedAt: number
  current: boolean
}

const millis = (value: unknown) =>
  (value as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0

async function main() {
  initializeFirebaseAdmin()
  const users = await getFirestore()
    .collection('users')
    .select('pushToken', 'pushTokens', 'pushTokenUpdatedAt')
    .get()

  const byToken = new Map<string, Saved[]>()
  for (const doc of users.docs) {
    const data = doc.data()
    const mine = new Map<string, Saved>()
    const devices = Object.values(
      (data.pushTokens ?? {}) as Record<string, { token?: string; registeredAt?: unknown }>
    )
    for (const device of devices) {
      if (!device?.token) continue
      const renewedAt = millis(device.registeredAt)
      mine.set(device.token, { userId: doc.id, token: device.token, renewedAt, current: false })
    }
    if (typeof data.pushToken === 'string') {
      const renewedAt = Math.max(
        millis(data.pushTokenUpdatedAt),
        mine.get(data.pushToken)?.renewedAt ?? 0
      )
      mine.set(data.pushToken, { userId: doc.id, token: data.pushToken, renewedAt, current: true })
    }
    for (const saved of mine.values()) {
      byToken.set(saved.token, [...(byToken.get(saved.token) ?? []), saved])
    }
  }

  const remove: Saved[] = []
  let shared = 0
  let old = 0
  for (const owners of byToken.values()) {
    const [latest, ...earlier] = owners.sort((a, b) => b.renewedAt - a.renewedAt)
    shared += earlier.length
    remove.push(...earlier)
    if (!latest.current && Date.now() - latest.renewedAt > OLD_MS) {
      old++
      remove.push(latest)
    }
  }

  if (apply) {
    for (const saved of remove) await removeDeviceToken(saved.userId, saved.token)
  }

  console.log(apply ? 'APPLIED' : 'DRY RUN (nothing written; add --apply to write)')
  console.log({ addresses: byToken.size, sharedCopies: shared, oldEntries: old })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
