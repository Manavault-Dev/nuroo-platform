import { beforeEach, describe, expect, it, vi } from 'vitest'
import admin from 'firebase-admin'

type Data = Record<string, unknown>
const users = new Map<string, Data>()

/** `set` with merge as Firestore does it: maps merge, keys are literal, delete removes. */
function merge(target: Data, patch: Data) {
  const isDelete = (v: unknown) =>
    v instanceof admin.firestore.FieldValue && v.isEqual(admin.firestore.FieldValue.delete())
  for (const [key, value] of Object.entries(patch)) {
    if (isDelete(value)) delete target[key]
    else if (value?.constructor === Object) {
      target[key] = { ...(target[key] as Data) }
      merge(target[key] as Data, value as Data)
    } else target[key] = value
  }
}

vi.mock('../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({
    doc: (path: string) => {
      const id = path.split('/')[1]
      return {
        get: async () => ({ exists: users.has(id), data: () => users.get(id) }),
        set: async (patch: Data) => {
          const current = users.get(id) ?? {}
          merge(current, patch)
          users.set(id, current)
        },
      }
    },
    collection: () => ({
      where: (field: unknown, _op: string, token: string) => ({
        get: async () => ({
          docs: [...users]
            .filter(([, data]) =>
              field === 'pushToken'
                ? data.pushToken === token
                : Object.values((data.pushTokens ?? {}) as Data).some(
                    (device) => (device as Data).token === token
                  )
            )
            .map(([id]) => ({ id })),
        }),
      }),
    }),
  }),
}))

import {
  deactivateDeviceToken,
  getUserPushTokens,
  registerDeviceToken,
  removeDeviceToken,
} from './deviceTokens.js'

const PHONE = 'ExponentPushToken[phone]'
const TABLET = 'ExponentPushToken[tablet]'

beforeEach(() => users.clear())

describe('push addresses', () => {
  it('reaches every device of a user, not only the last one', async () => {
    await registerDeviceToken('mum', PHONE)
    await registerDeviceToken('mum', TABLET)

    expect((await getUserPushTokens('mum')).sort()).toEqual([PHONE, TABLET])
  })

  it('keeps the other devices when one signs out', async () => {
    await registerDeviceToken('mum', PHONE)
    await registerDeviceToken('mum', TABLET)

    await deactivateDeviceToken('mum', TABLET)

    expect(await getUserPushTokens('mum')).toEqual([PHONE])
  })

  it('forgets a device that no longer exists', async () => {
    await registerDeviceToken('mum', PHONE)

    await removeDeviceToken('mum', PHONE)

    expect(await getUserPushTokens('mum')).toEqual([])
  })

  it('takes a phone away from the account that used it before', async () => {
    await registerDeviceToken('mum', PHONE)
    await registerDeviceToken('mum', TABLET)

    await registerDeviceToken('dad', PHONE)

    expect(await getUserPushTokens('mum')).toEqual([TABLET])
    expect(await getUserPushTokens('dad')).toEqual([PHONE])
  })

  it('ignores the map keys, which are not addresses', async () => {
    users.set('mum', { pushTokens: { ExponentPushToken_old_: {} } })

    expect(await getUserPushTokens('mum')).toEqual([])
  })
})
