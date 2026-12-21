import { describe, expect, it } from 'vitest'

import { pickStoredProfileName, updateChildProfile } from '../children.service.js'

/** A tiny in-memory Firestore: documents by path, `set(..., { merge: true })` and `get`. */
function fakeDb(initial: Record<string, Record<string, unknown>>) {
  const docs = new Map(Object.entries(initial).map(([k, v]) => [k, { ...v }]))
  const db = {
    doc: (path: string) => ({
      get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
      set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
        docs.set(path, opts?.merge ? { ...(docs.get(path) ?? {}), ...data } : { ...data })
      },
    }),
  }
  return { db: db as never, docs }
}

const LINK = 'organizations/org1/children/kid1'
const OWN = 'children/kid1'

describe('renaming a child', () => {
  it('keeps the new name after a reload for a child a parent linked through the app', async () => {
    // The parent's registered name is stored as `childName` on the centre's link.
    const { db, docs } = fakeDb({
      [LINK]: { assigned: true, childName: 'Аня Старая', parentUserId: 'p1' },
      [OWN]: { name: 'Аня Старая' },
    })

    await updateChildProfile(db, 'org1', 'kid1', { fullName: 'Анна Новая' })

    // what the list reads on the next load
    expect(pickStoredProfileName(docs.get(LINK))).toBe('Анна Новая')
    expect(pickStoredProfileName(docs.get(OWN))).toBe('Анна Новая')
  })

  it('also keeps it for a child the centre added itself', async () => {
    const { db, docs } = fakeDb({
      [LINK]: { assigned: true, name: 'Берик' },
      [OWN]: { name: 'Берик' },
    })
    await updateChildProfile(db, 'org1', 'kid1', { fullName: 'Берик Алиев' })
    expect(pickStoredProfileName(docs.get(LINK))).toBe('Берик Алиев')
  })

  it('builds the name from first and last name, and writes every field readers use', async () => {
    const { db, docs } = fakeDb({ [LINK]: { childName: 'Х' }, [OWN]: {} })
    await updateChildProfile(db, 'org1', 'kid1', { firstName: 'Айдай', lastName: 'Бекова' })
    expect(docs.get(LINK)).toMatchObject({
      fullName: 'Айдай Бекова',
      name: 'Айдай Бекова',
      childName: 'Айдай Бекова',
    })
  })

  it('does not touch the name when something else is edited', async () => {
    const { db, docs } = fakeDb({ [LINK]: { childName: 'Аня' }, [OWN]: {} })
    await updateChildProfile(db, 'org1', 'kid1', { diagnosis: 'x' })
    expect(docs.get(LINK)).toMatchObject({ childName: 'Аня', diagnosis: 'x' })
    expect(docs.get(LINK)).not.toHaveProperty('name')
  })

  it('shows the centre rename for a child whose old rename was lost behind childName', () => {
    // data as left by the old code: rename wrote name/fullName, childName stayed
    expect(
      pickStoredProfileName({ childName: 'Аня Старая', name: 'Анна Новая', fullName: 'Анна Новая' })
    ).toBe('Анна Новая')
  })
})
