/**
 * Where expenses live, and the few reads and writes the routes share.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { docToCategory, PRESET_CATEGORIES, type CategoryDoc } from './expenseModel.js'

export const EXPENSES = (orgId: string) => `organizations/${orgId}/expenses`
export const RECURRING = (orgId: string) => `organizations/${orgId}/recurringExpenses`
export const CATEGORIES = (orgId: string) => `organizations/${orgId}/expenseCategories`
const SEED_MARKER = (orgId: string) => `organizations/${orgId}/expenseSettings/categories`

/**
 * Give the organization its starting categories the first time it asks for them. A marker
 * says it was done, so an organization that archives them all is not given them again.
 * The categories' ids are fixed, so two first requests at once cannot make two of each.
 */
export async function ensureCategories(db: Firestore, orgId: string): Promise<void> {
  const marker = db.doc(SEED_MARKER(orgId))
  if ((await marker.get()).exists) return

  await db.runTransaction(async (tx) => {
    if ((await tx.get(marker)).exists) return
    const now = new Date()
    PRESET_CATEGORIES.forEach((preset, index) => {
      tx.set(db.doc(`${CATEGORIES(orgId)}/${preset.key}`), {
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
    tx.set(marker, { seededAt: now, version: 1 })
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
