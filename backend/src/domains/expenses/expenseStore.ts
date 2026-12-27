/**
 * Where expenses live, and the few reads and writes the routes share.
 */
import type { Firestore } from 'firebase-admin/firestore'
import {
  CATEGORY_LIST_VERSION,
  docToCategory,
  PRESET_CATEGORIES,
  type CategoryDoc,
} from './expenseModel.js'

export const EXPENSES = (orgId: string) => `organizations/${orgId}/expenses`
export const RECURRING = (orgId: string) => `organizations/${orgId}/recurringExpenses`
export const CATEGORIES = (orgId: string) => `organizations/${orgId}/expenseCategories`
const SEED_MARKER = (orgId: string) => `organizations/${orgId}/expenseSettings/categories`

/**
 * Give the organization its starting categories the first time it asks for them. A marker
 * says it was done, so an organization that archives them all is not given them again.
 * The categories' ids are fixed, so two first requests at once cannot make two of each.
 *
 * When the list later grows (a new preset with a higher `since`), an organization set up
 * before gets just the new ones, once, and the marker moves to the new version.
 */
export async function ensureCategories(db: Firestore, orgId: string): Promise<void> {
  const marker = db.doc(SEED_MARKER(orgId))
  const seen = await marker.get()
  if (seen.exists && Number(seen.data()?.version ?? 1) >= CATEGORY_LIST_VERSION) return

  await db.runTransaction(async (tx) => {
    const current = await tx.get(marker)
    const doneVersion = current.exists ? Number(current.data()?.version ?? 1) : 0
    if (doneVersion >= CATEGORY_LIST_VERSION) return
    // Read before writing: a transaction may not read after its first write.
    const wanted = PRESET_CATEGORIES.map((preset, index) => ({ preset, index })).filter(
      ({ preset }) => (preset.since ?? 1) > doneVersion
    )
    const refs = wanted.map(({ preset }) => db.doc(`${CATEGORIES(orgId)}/${preset.key}`))
    const existing = await Promise.all(refs.map((ref) => tx.get(ref)))
    // someone may already have made "Вывоз мусора" by hand: do not add a second one
    const names = new Set(
      (await tx.get(db.collection(CATEGORIES(orgId)))).docs.map((d) =>
        String(d.data().name ?? '')
          .trim()
          .toLowerCase()
      )
    )
    const now = new Date()
    wanted.forEach(({ preset, index }, i) => {
      if (existing[i].exists || names.has(preset.name.trim().toLowerCase())) return
      tx.set(refs[i], {
        name: preset.name,
        color: preset.color,
        kind: preset.kind,
        archived: false,
        system: true,
        presetKey: preset.key,
        sortOrder: index,
        createdBy: null,
        createdAt: now,
        updatedAt: now,
      })
    })
    tx.set(
      marker,
      current.exists
        ? { version: CATEGORY_LIST_VERSION, updatedAt: now }
        : { seededAt: now, version: CATEGORY_LIST_VERSION },
      { merge: true }
    )
  })
}

/** Every category of the organization, archived ones too, in their listed order. */
export async function loadCategories(db: Firestore, orgId: string): Promise<CategoryDoc[]> {
  const snap = await db.collection(CATEGORIES(orgId)).get()
  return snap.docs
    .map((d) => docToCategory(d.id, d.data()))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ru'))
}

export async function branchExists(
  db: Firestore,
  orgId: string,
  branchId: string
): Promise<boolean> {
  return (await db.doc(`organizations/${orgId}/branches/${branchId}`).get()).exists
}

/** Does any expense still point at this category? Then its history depends on it. */
export async function categoryInUse(
  db: Firestore,
  orgId: string,
  categoryId: string
): Promise<boolean> {
  const snap = await db
    .collection(EXPENSES(orgId))
    .where('categoryId', '==', categoryId)
    .limit(1)
    .get()
  return !snap.empty
}

/** A person's name for the screens and files: who entered a record. Empty when unknown. */
export async function authorNames(db: Firestore, uids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(uids.filter(Boolean))]
  const names = new Map<string, string>()
  for (let i = 0; i < unique.length; i += 25) {
    await Promise.all(
      unique.slice(i, i + 25).map(async (uid) => {
        const d = (await db.doc(`users/${uid}`).get()).data()
        names.set(uid, String(d?.name || d?.fullName || d?.displayName || d?.email || ''))
      })
    )
  }
  return names
}
