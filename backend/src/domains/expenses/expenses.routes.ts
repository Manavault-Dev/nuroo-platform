import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import { parsePeriod } from '../payments/invoiceReport.js'
import {
  createExpenseSchema,
  docToExpense,
  EXPENSE_CURRENCY,
  PAYMENT_METHODS,
  roundMoney,
  updateExpenseSchema,
} from './expenseModel.js'
import { deleteReceiptFile } from './expenseReceipts.js'
import { EXPENSES, authorNames } from './expenseStore.js'
import { checkBranch, checkCategory } from './expenseChecks.js'
import { errorSchema, orgParamsSchema, readBody, WRITE_RATE_LIMIT } from './expenseHttp.js'

/** More expenses than this in one period: say so, rather than quietly cut the list. */
export const MAX_EXPENSES = 5000

const PERIOD_ERRORS = {
  invalid_date: 'Dates must be written as YYYY-MM-DD',
  reversed: 'The start date is after the end date',
  too_long: 'A period can be at most one year',
} as const

const expenseParamsSchema = {
  type: 'object',
  required: ['orgId', 'expenseId'],
  properties: { orgId: { type: 'string' }, expenseId: { type: 'string' } },
} as const

interface ListQuery {
  from?: string
  to?: string
  branchId?: string
  categoryId?: string
  paymentMethod?: string
}

const notFound = (reply: FastifyReply) =>
  reply.code(404).send({ error: 'Expense not found', code: 'EXPENSE_NOT_FOUND' })

export const expensesRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET /orgs/:orgId/expenses — the expenses of a period ──
  fastify.get<{ Params: { orgId: string }; Querystring: ListQuery }>(
    '/orgs/:orgId/expenses',
    {
      schema: {
        tags: ['Expenses'],
        summary: 'List the expenses of a period (organization admins)',
        params: orgParamsSchema,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const q = request.query
      const period = parsePeriod(q.from, q.to)
      if (period.ok === false) {
        return reply.code(400).send({ error: PERIOD_ERRORS[period.reason], code: 'INVALID_PERIOD' })
      }
      if (
        q.paymentMethod !== undefined &&
        !(PAYMENT_METHODS as readonly string[]).includes(q.paymentMethod)
      ) {
        return reply
          .code(400)
          .send({ error: 'Unknown paymentMethod', code: 'INVALID_PAYMENT_METHOD' })
      }

      const snap = await getFirestore()
        .collection(EXPENSES(orgId))
        .where('date', '>=', period.from)
        .where('date', '<=', period.to)
        .limit(MAX_EXPENSES + 1)
        .get()

      const branch = memberBranchScope(member) ?? q.branchId
      const expenses = snap.docs
        .slice(0, MAX_EXPENSES)
        .map((d) => docToExpense(d.id, d.data()))
        .filter((e) => (branch ? e.branchId === branch : true))
        .filter((e) => (q.categoryId ? e.categoryId === q.categoryId : true))
        .filter((e) => (q.paymentMethod ? e.paymentMethod === q.paymentMethod : true))
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
        )

      const names = await authorNames(
        getFirestore(),
        expenses.map((e) => e.createdBy)
      )

      return {
        ok: true,
        truncated: snap.docs.length > MAX_EXPENSES,
        currency: EXPENSE_CURRENCY,
        total: roundMoney(expenses.reduce((sum, e) => sum + e.amount, 0)),
        expenses,
        // who entered each expense, by the uid on the expense
        authors: Object.fromEntries(names),
      }
    }
  )

  // ── POST /orgs/:orgId/expenses — write an expense down ──
  fastify.post<{ Params: { orgId: string }; Body: unknown }>(
    '/orgs/:orgId/expenses',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Record an expense (organization admins)',
        params: orgParamsSchema,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(createExpenseSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      // An admin of one branch writes down that branch's expenses, and no others.
      if (scope && body.branchId && body.branchId !== scope) {
        return reply
          .code(403)
          .send({ error: 'You can only record expenses of your own branch', code: 'BRANCH_SCOPE' })
      }
      const branchId = scope ?? body.branchId ?? null
      if (branchId && !scope && !(await checkBranch(db, orgId, branchId, reply))) return
      if (!(await checkCategory(db, orgId, body.categoryId, reply))) return

      const now = new Date()
      const ref = db.collection(EXPENSES(orgId)).doc()
      const data = {
        amount: body.amount,
        currency: EXPENSE_CURRENCY,
        date: body.date,
        categoryId: body.categoryId,
        branchId,
        paymentMethod: body.paymentMethod,
        counterparty: body.counterparty || null,
        comment: body.comment || null,
        receipt: null,
        createdBy: member.uid,
        createdAt: now,
        updatedAt: now,
      }
      await ref.set(data)

      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: ref.id,
        action: 'expense.created',
        actorId: member.uid,
        actorRole: 'org_admin',
        after: { amount: data.amount, date: data.date, categoryId: data.categoryId, branchId },
      })
      return reply.code(201).send({ ok: true, expense: docToExpense(ref.id, data) })
    }
  )

  // ── PATCH /orgs/:orgId/expenses/:expenseId — correct an expense ──
  fastify.patch<{ Params: { orgId: string; expenseId: string }; Body: unknown }>(
    '/orgs/:orgId/expenses/:expenseId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Change an expense (organization admins)',
        params: expenseParamsSchema,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, expenseId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(updateExpenseSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const ref = db.doc(`${EXPENSES(orgId)}/${expenseId}`)
      const snap = await ref.get()
      const scope = memberBranchScope(member)
      if (!snap.exists) return notFound(reply)
      const current = docToExpense(expenseId, snap.data() ?? {})
      // Another branch's expense is not visible to this admin at all.
      if (scope && current.branchId !== scope) return notFound(reply)

      if (scope && body.branchId !== undefined && body.branchId !== scope) {
        return reply
          .code(403)
          .send({ error: 'You can only record expenses of your own branch', code: 'BRANCH_SCOPE' })
      }
      if (!scope && body.branchId && body.branchId !== current.branchId) {
        if (!(await checkBranch(db, orgId, body.branchId, reply))) return
      }
      // Keeping an expense in a category that was archived since is fine; moving it into one is not.
      if (body.categoryId !== undefined && body.categoryId !== current.categoryId) {
        if (!(await checkCategory(db, orgId, body.categoryId, reply))) return
      }

      const patch: Record<string, unknown> = { updatedAt: new Date() }
      for (const [key, value] of Object.entries(body)) {
        patch[key] = (key === 'counterparty' || key === 'comment') && !value ? null : value
      }
      await ref.set(patch, { merge: true })

      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: expenseId,
        action: 'expense.updated',
        actorId: member.uid,
        actorRole: 'org_admin',
        before: { amount: current.amount, date: current.date, categoryId: current.categoryId },
        after: body as Record<string, unknown>,
      })
      const updated = await ref.get()
      return { ok: true, expense: docToExpense(expenseId, updated.data() ?? {}) }
    }
  )

  // ── DELETE /orgs/:orgId/expenses/:expenseId — remove a wrong entry ──
  fastify.delete<{ Params: { orgId: string; expenseId: string } }>(
    '/orgs/:orgId/expenses/:expenseId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Delete an expense (organization admins)',
        params: expenseParamsSchema,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, expenseId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const ref = db.doc(`${EXPENSES(orgId)}/${expenseId}`)
      const snap = await ref.get()
      if (!snap.exists) return notFound(reply)
      const current = docToExpense(expenseId, snap.data() ?? {})
      const scope = memberBranchScope(member)
      if (scope && current.branchId !== scope) return notFound(reply)

      const receiptId = (snap.data()?.receipt as { id?: string } | null | undefined)?.id
      await ref.delete()
      await deleteReceiptFile(orgId, expenseId, receiptId)
      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: expenseId,
        action: 'expense.deleted',
        actorId: member.uid,
        actorRole: 'org_admin',
        before: {
          amount: current.amount,
          date: current.date,
          categoryId: current.categoryId,
          branchId: current.branchId,
        },
      })
      return { ok: true }
    }
  )
}
