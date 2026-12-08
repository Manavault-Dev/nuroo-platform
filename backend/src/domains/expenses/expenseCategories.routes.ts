import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import {
  createCategorySchema,
  DEFAULT_CATEGORY_COLOR,
  docToCategory,
  sameCategoryName,
  updateCategorySchema,
  type CategoryDoc,
} from './expenseModel.js'
import { CATEGORIES, categoryInUse, ensureCategories, loadCategories } from './expenseStore.js'
import { errorSchema, orgParamsSchema, readBody, WRITE_RATE_LIMIT } from './expenseHttp.js'

const categoryParamsSchema = {
  type: 'object',
  required: ['orgId', 'categoryId'],
  properties: { orgId: { type: 'string' }, categoryId: { type: 'string' } },
} as const

const BRANCH_ADMIN_MESSAGE = 'Only admins of the whole organization can manage categories'

export const expenseCategoriesRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET /orgs/:orgId/expense-categories — every category, archived ones too ──
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/expense-categories',
    {
      schema: {
        tags: ['Expenses'],
        summary: 'List the expense categories (organization admins)',
        params: orgParamsSchema,
        response: { 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      await ensureCategories(db, orgId)
      return { ok: true, categories: await loadCategories(db, orgId) }
    }
  )

  // ── POST /orgs/:orgId/expense-categories — a category of the organization's own ──
  fastify.post<{ Params: { orgId: string }; Body: unknown }>(
    '/orgs/:orgId/expense-categories',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Create an expense category (admins of the whole organization)',
        params: orgParamsSchema,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 409: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      if (memberBranchScope(member)) {
        return reply.code(403).send({ error: BRANCH_ADMIN_MESSAGE, code: 'BRANCH_SCOPE' })
      }
      const body = readBody(createCategorySchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      await ensureCategories(db, orgId)
      const existing = await loadCategories(db, orgId)
      if (existing.some((c) => !c.archived && sameCategoryName(c.name, body.name))) {
        return reply
          .code(409)
          .send({ error: 'A category with this name already exists', code: 'DUPLICATE_NAME' })
      }

      const now = new Date()
      const ref = db.collection(CATEGORIES(orgId)).doc()
      const data = {
        name: body.name,
        color: body.color ?? DEFAULT_CATEGORY_COLOR,
        kind: body.kind ?? 'operating',
        archived: false,
        system: false,
        presetKey: null,
        sortOrder: Math.max(-1, ...existing.map((c) => c.sortOrder)) + 1,
        createdBy: member.uid,
        createdAt: now,
        updatedAt: now,
      }
      await ref.set(data)

      writeAudit({
        db,
        orgId,
        entityType: 'expenseCategory',
        entityId: ref.id,
        action: 'expense.category_created',
        actorId: member.uid,
        actorRole: 'org_admin',
        after: { name: data.name, kind: data.kind },
      })
      return reply.code(201).send({ ok: true, category: docToCategory(ref.id, data) })
    }
  )

  // ── PATCH /orgs/:orgId/expense-categories/:categoryId — rename, recolour, archive ──
  fastify.patch<{ Params: { orgId: string; categoryId: string }; Body: unknown }>(
    '/orgs/:orgId/expense-categories/:categoryId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Rename, recolour, archive or restore an expense category',
        params: categoryParamsSchema,
        response: {
          400: errorSchema,
          401: errorSchema,
          403: errorSchema,
          404: errorSchema,
          409: errorSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, categoryId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      if (memberBranchScope(member)) {
        return reply.code(403).send({ error: BRANCH_ADMIN_MESSAGE, code: 'BRANCH_SCOPE' })
      }
      const body = readBody(updateCategorySchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const ref = db.doc(`${CATEGORIES(orgId)}/${categoryId}`)
      const snap = await ref.get()
      if (!snap.exists) {
        return reply.code(404).send({ error: 'Category not found', code: 'CATEGORY_NOT_FOUND' })
      }
      const current = docToCategory(categoryId, snap.data() ?? {})

      // Reports split operating from capital spending: moving a category that already has
      // expenses would silently change what past months say.
      if (body.kind !== undefined && body.kind !== current.kind) {
        if (await categoryInUse(db, orgId, categoryId)) {
          return reply.code(409).send({
            error: 'This category already has expenses, so its type cannot change',
            code: 'CATEGORY_IN_USE',
          })
        }
      }

      const nextName = body.name ?? current.name
      const nextArchived = body.archived ?? current.archived
      if (!nextArchived && (body.name !== undefined || body.archived === false)) {
        const others = (await loadCategories(db, orgId)).filter((c) => c.id !== categoryId)
        if (others.some((c) => !c.archived && sameCategoryName(c.name, nextName))) {
          return reply
            .code(409)
            .send({ error: 'A category with this name already exists', code: 'DUPLICATE_NAME' })
        }
      }

      const patch = { ...body, updatedAt: new Date() }
      await ref.set(patch, { merge: true })

      writeAudit({
        db,
        orgId,
        entityType: 'expenseCategory',
        entityId: categoryId,
        action: 'expense.category_updated',
        actorId: member.uid,
        actorRole: 'org_admin',
        before: { name: current.name, kind: current.kind, archived: current.archived },
        after: body as Record<string, unknown>,
      })
      const updated: CategoryDoc = { ...current, ...body }
      return { ok: true, category: updated }
    }
  )

  // ── DELETE /orgs/:orgId/expense-categories/:categoryId — only one nobody used ──
  fastify.delete<{ Params: { orgId: string; categoryId: string } }>(
    '/orgs/:orgId/expense-categories/:categoryId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Delete a category that has no expenses (otherwise archive it)',
        params: categoryParamsSchema,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema, 409: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, categoryId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      if (memberBranchScope(member)) {
        return reply.code(403).send({ error: BRANCH_ADMIN_MESSAGE, code: 'BRANCH_SCOPE' })
      }

      const db = getFirestore()
      const ref = db.doc(`${CATEGORIES(orgId)}/${categoryId}`)
      const snap = await ref.get()
      if (!snap.exists) {
        return reply.code(404).send({ error: 'Category not found', code: 'CATEGORY_NOT_FOUND' })
      }
      const current = docToCategory(categoryId, snap.data() ?? {})
      if (current.system) {
        return reply.code(409).send({
          error: 'A standard category cannot be deleted — archive it instead',
          code: 'CATEGORY_IS_SYSTEM',
        })
      }
      if (await categoryInUse(db, orgId, categoryId)) {
        return reply.code(409).send({
          error: 'This category has expenses — archive it so the history stays intact',
          code: 'CATEGORY_IN_USE',
        })
      }

      await ref.delete()
      writeAudit({
        db,
        orgId,
        entityType: 'expenseCategory',
        entityId: categoryId,
        action: 'expense.category_deleted',
        actorId: member.uid,
        actorRole: 'org_admin',
        before: { name: current.name },
      })
      return { ok: true }
    }
  )
}
