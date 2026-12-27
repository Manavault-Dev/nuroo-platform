import { describe, expect, it } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'
import { ensureCategories } from '../expenseStore.js'
import { CATEGORY_LIST_VERSION, PRESET_CATEGORIES } from '../expenseModel.js'

/** A tiny in-memory Firestore: just the calls ensureCategories makes. */
function fakeDb(initial: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>(Object.entries(initial))
  const snap = (path: string) => ({
    exists: store.has(path),
    data: () => store.get(path),
    id: path.split('/').pop() as string,
  })
  const db = {
    doc: (path: string) => ({ path, get: async () => snap(path) }),
    collection: (path: string) => ({ path }),
    runTransaction: async (fn: (tx: unknown) => Promise<void>) => {
      const writes: Array<[string, Record<string, unknown>, boolean]> = []
      const tx = {
        get: async (ref: { path: string }) =>
          'get' in ref
            ? snap(ref.path)
            : {
                docs: [...store.entries()]
                  .filter(
                    ([k]) =>
                      k.startsWith(`${ref.path}/`) && !k.slice(ref.path.length + 1).includes('/')
                  )
                  .map(([k]) => snap(k)),
              },
        set: (ref: { path: string }, data: Record<string, unknown>, opts?: { merge?: boolean }) =>
          writes.push([ref.path, data, !!opts?.merge]),
      }
      await fn(tx)
      for (const [path, data, merge] of writes)
        store.set(path, merge ? { ...(store.get(path) ?? {}), ...data } : data)
    },
  }
  return { db: db as unknown as Firestore, store }
}

const CATS = 'organizations/o1/expenseCategories'
const MARKER = 'organizations/o1/expenseSettings/categories'

describe('ensureCategories', () => {
  it('gives a new organization every preset and marks the current version', async () => {
    const { db, store } = fakeDb()
    await ensureCategories(db, 'o1')
    expect([...store.keys()].filter((k) => k.startsWith(CATS + '/'))).toHaveLength(
      PRESET_CATEGORIES.length
    )
    expect(store.get(MARKER)?.version).toBe(CATEGORY_LIST_VERSION)
    expect(store.get(`${CATS}/waste`)?.name).toBe('Вывоз мусора')
  })

  it('tops an older organization up with only the new preset, once', async () => {
    const { db, store } = fakeDb({
      [MARKER]: { version: 1 },
      [`${CATS}/rent`]: { name: 'Аренда' },
      // this organization archived a category of the first list: it must not come back
    })
    await ensureCategories(db, 'o1')
    expect(store.get(`${CATS}/waste`)?.name).toBe('Вывоз мусора')
    expect(store.has(`${CATS}/payroll`)).toBe(false)
    expect(store.get(MARKER)?.version).toBe(CATEGORY_LIST_VERSION)
    const before = store.size
    await ensureCategories(db, 'o1')
    expect(store.size).toBe(before)
  })

  it('does not add a second one when the organization already made it by hand', async () => {
    const { db, store } = fakeDb({
      [MARKER]: { version: 1 },
      [`${CATS}/abc123`]: { name: ' вывоз мусора ' },
    })
    await ensureCategories(db, 'o1')
    expect(store.has(`${CATS}/waste`)).toBe(false)
    expect(store.get(MARKER)?.version).toBe(CATEGORY_LIST_VERSION)
  })
})
