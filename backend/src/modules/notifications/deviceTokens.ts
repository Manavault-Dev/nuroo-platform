/**
 * Push addresses of a user's devices.
 *
 * `users/{uid}.pushTokens` is a map with one entry per device. The entry's key is the address
 * with the brackets replaced, so the address itself is only in the entry's `token` field.
 * `users/{uid}.pushToken` is the last registered address, kept for older data.
 */
import admin from 'firebase-admin'
import { getFirestore } from '../../infrastructure/database/firebase.js'

const keyOf = (token: string) => token.replace(/[[\]]/g, '_')

const isExpoToken = (value: unknown): value is string =>
  typeof value === 'string' && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(value)

export async function getUserPushTokens(userId: string): Promise<string[]> {
  try {
    const data = (await getFirestore().doc(`users/${userId}`).get()).data()
    const devices = Object.values(
      (data?.pushTokens ?? {}) as Record<string, { token?: unknown } | undefined>
    )
    const all = [data?.pushToken, ...devices.map((device) => device?.token)]
    return [...new Set(all.filter(isExpoToken))]
  } catch (err) {
    console.error('[Notifications] Failed to read push tokens:', err)
    return []
  }
}

/** Forget one device of a user. Other devices keep receiving. */
export async function removeDeviceToken(userId: string, token: string): Promise<void> {
  const ref = getFirestore().doc(`users/${userId}`)
  const snap = await ref.get()
  if (!snap.exists) return
  // A nested object, not a dotted key: `set` would take 'pushTokens.x' as a field name.
  await ref.set(
    {
      pushTokens: { [keyOf(token)]: admin.firestore.FieldValue.delete() },
      ...(snap.data()?.pushToken === token
        ? { pushToken: admin.firestore.FieldValue.delete() }
        : {}),
    },
    { merge: true }
  )
}

/** A phone belongs to one account: whoever used it before must stop receiving on it. */
async function releaseFromOtherAccounts(userId: string, token: string): Promise<void> {
  const users = getFirestore().collection('users')
  const found = await Promise.all([
    users.where('pushToken', '==', token).get(),
    users
      .where(new admin.firestore.FieldPath('pushTokens', keyOf(token), 'token'), '==', token)
      .get(),
  ])
  const others = new Set(found.flatMap((snap) => snap.docs.map((doc) => doc.id)))
  others.delete(userId)
  await Promise.all([...others].map((other) => removeDeviceToken(other, token)))
}

export async function registerDeviceToken(userId: string, token: string): Promise<void> {
  try {
    await releaseFromOtherAccounts(userId, token)
  } catch (err) {
    // Registering matters more than the clean-up.
    console.error('[Notifications] Failed to release token from other accounts:', err)
  }
  await getFirestore()
    .doc(`users/${userId}`)
    .set(
      {
        pushTokens: {
          [keyOf(token)]: {
            token,
            registeredAt: admin.firestore.FieldValue.serverTimestamp(),
          },
        },
        pushToken: token,
        pushTokenUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
}

export async function deactivateDeviceToken(userId: string, token?: string): Promise<void> {
  if (token) return removeDeviceToken(userId, token)
  await getFirestore().doc(`users/${userId}`).set(
    {
      pushTokens: admin.firestore.FieldValue.delete(),
      pushToken: admin.firestore.FieldValue.delete(),
      pushTokenUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  )
}
