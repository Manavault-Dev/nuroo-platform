import type { FastifyReply } from 'fastify'
import type { Firestore } from 'firebase-admin/firestore'
import { docToCategory } from './expenseModel.js'
import { branchExists, CATEGORIES, ensureCategories } from './expenseStore.js'

/** A category an expense may be filed under: it exists and has not been archived. */
export async function checkCategory(
  db: Firestore,
  orgId: string,
  categoryId: string,
  reply: FastifyReply
): Promise<boolean> {
  await ensureCategories(db, orgId)
  const snap = await db.doc(`${CATEGORIES(orgId)}/${categoryId}`).get()
  if (!snap.exists) {
    reply.code(400).send({ error: 'Category not found', code: 'CATEGORY_NOT_FOUND' })
    return false
  }
  if (docToCategory(categoryId, snap.data() ?? {}).archived) {
    reply
      .code(400)
      .send({ error: 'This category is archived — choose another', code: 'CATEGORY_ARCHIVED' })
    return false
  }
  return true
}

export async function checkBranch(
  db: Firestore,
  orgId: string,
  branchId: string,
  reply: FastifyReply
): Promise<boolean> {
  if (await branchExists(db, orgId, branchId)) return true
  reply.code(400).send({ error: 'Branch not found', code: 'BRANCH_NOT_FOUND' })
  return false
}
