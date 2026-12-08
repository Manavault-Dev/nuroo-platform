import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import { todayInOrgTime } from '../payments/invoiceReport.js'
import { EXPENSE_CURRENCY } from './expenseModel.js'
import { EXPENSES, RECURRING } from './expenseStore.js'
import { checkBranch, checkCategory } from './expenseChecks.js'
import { errorSchema, orgParamsSchema, readBody, WRITE_RATE_LIMIT } from './expenseHttp.js'
import {
  createRecurringSchema,
  DEFAULT_REMIND_DAYS,
  docToRecurring,
  payRecurringSchema,
  skipRecurringSchema,
  updateRecurringSchema,
} from './recurringModel.js'
import { nextDueAfter } from './recurrence.js'

const idParamsSchema = {
  type: 'object',
  required: ['orgId', 'recurringId'],
  properties: { orgId: { type: 'string' }, recurringId: { type: 'string' } },
} as const

const notFound = (reply: FastifyReply) =>
  reply.code(404).send({ error: 'Regular payment not found', code: 'RECURRING_NOT_FOUND' })

const alreadyHandled = (reply: FastifyReply) =>
  reply.code(409).send({
    error: 'This payment was already marked — reload the list',
    code: 'ALREADY_HANDLED',
  })

const BRANCH_MESSAGE = 'You can only manage payments of your own branch'

export const recurringExpensesRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET /orgs/:orgId/recurring-expenses — regular payments with their state ──
  fastify.get<{ Params: { orgId: string } }>(
    '/orgs/:orgId/recurring-expenses',
    {
      schema: {
        tags: ['Expenses'],
        summary: 'List the regular payments with what is due, paid and overdue',
        params: orgParamsSchema,
        response: { 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const today = todayInOrgTime()
      const scope = memberBranchScope(member)
      const snap = await getFirestore().collection(RECURRING(orgId)).get()
      const payments = snap.docs
        .map((d) => docToRecurring(d.id, d.data(), today))
        .filter((p) => (scope ? p.branchId === scope : true))
        // what needs attention first: the soonest date, paused ones last
        .sort(
          (a, b) =>
            Number(b.active) - Number(a.active) || a.nextDueDate.localeCompare(b.nextDueDate)
        )
      return { ok: true, today, payments }
    }
  )

  // ── POST /orgs/:orgId/recurring-expenses — start a regular payment ──
  fastify.post<{ Params: { orgId: string }; Body: unknown }>(
    '/orgs/:orgId/recurring-expenses',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Create a regular monthly payment',
        params: orgParamsSchema,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(createRecurringSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope && body.branchId && body.branchId !== scope) {
        return reply.code(403).send({ error: BRANCH_MESSAGE, code: 'BRANCH_SCOPE' })
      }
      const branchId = scope ?? body.branchId ?? null
      if (branchId && !scope && !(await checkBranch(db, orgId, branchId, reply))) return
      if (!(await checkCategory(db, orgId, body.categoryId, reply))) return

      const now = new Date()
      const ref = db.collection(RECURRING(orgId)).doc()
      const data = {
        title: body.title || null,
        amount: body.amount,
        currency: EXPENSE_CURRENCY,
        categoryId: body.categoryId,
        branchId,
        paymentMethod: body.paymentMethod,
        counterparty: body.counterparty || null,
        comment: body.comment || null,
        dayOfMonth: Number(body.firstDueDate.slice(8)),
        nextDueDate: body.firstDueDate,
        remindDaysBefore: body.remindDaysBefore ?? DEFAULT_REMIND_DAYS,
        active: true,
        lastPaidFor: null,
        lastPaidAt: null,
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
        action: 'expense.recurring_created',
        actorId: member.uid,
        actorRole: 'org_admin',
        after: { amount: data.amount, nextDueDate: data.nextDueDate, categoryId: data.categoryId },
      })
      return reply
        .code(201)
        .send({ ok: true, payment: docToRecurring(ref.id, data, todayInOrgTime()) })
    }
  )

  // ── PATCH /orgs/:orgId/recurring-expenses/:recurringId — change, move or pause ──
  fastify.patch<{ Params: { orgId: string; recurringId: string }; Body: unknown }>(
    '/orgs/:orgId/recurring-expenses/:recurringId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Change a regular payment',
        params: idParamsSchema,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, recurringId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(updateRecurringSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const ref = db.doc(`${RECURRING(orgId)}/${recurringId}`)
      const snap = await ref.get()
      const scope = memberBranchScope(member)
      if (!snap.exists) return notFound(reply)
      const today = todayInOrgTime()
      const current = docToRecurring(recurringId, snap.data() ?? {}, today)
      if (scope && current.branchId !== scope) return notFound(reply)

      if (scope && body.branchId !== undefined && body.branchId !== scope) {
        return reply.code(403).send({ error: BRANCH_MESSAGE, code: 'BRANCH_SCOPE' })
      }
      if (!scope && body.branchId && body.branchId !== current.branchId) {
        if (!(await checkBranch(db, orgId, body.branchId, reply))) return
      }
      if (body.categoryId !== undefined && body.categoryId !== current.categoryId) {
        if (!(await checkCategory(db, orgId, body.categoryId, reply))) return
      }

      const patch: Record<string, unknown> = { updatedAt: new Date() }
      for (const [key, value] of Object.entries(body)) {
        patch[key] =
          (key === 'title' || key === 'counterparty' || key === 'comment') && !value ? null : value
      }
      // moving the next payment moves the day of the month the later ones fall on
      if (body.nextDueDate) patch.dayOfMonth = Number(body.nextDueDate.slice(8))
      await ref.set(patch, { merge: true })

      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: recurringId,
        action: 'expense.recurring_updated',
        actorId: member.uid,
        actorRole: 'org_admin',
        before: {
          amount: current.amount,
          nextDueDate: current.nextDueDate,
          active: current.active,
        },
        after: body as Record<string, unknown>,
      })
      const updated = await ref.get()
      return { ok: true, payment: docToRecurring(recurringId, updated.data() ?? {}, today) }
    }
  )

  // ── DELETE /orgs/:orgId/recurring-expenses/:recurringId ──
  fastify.delete<{ Params: { orgId: string; recurringId: string } }>(
    '/orgs/:orgId/recurring-expenses/:recurringId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Delete a regular payment (the expenses it already made stay)',
        params: idParamsSchema,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, recurringId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const ref = db.doc(`${RECURRING(orgId)}/${recurringId}`)
      const snap = await ref.get()
      if (!snap.exists) return notFound(reply)
      const current = docToRecurring(recurringId, snap.data() ?? {}, todayInOrgTime())
      const scope = memberBranchScope(member)
      if (scope && current.branchId !== scope) return notFound(reply)

      await ref.delete()
      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: recurringId,
        action: 'expense.recurring_deleted',
        actorId: member.uid,
        actorRole: 'org_admin',
        before: { amount: current.amount, categoryId: current.categoryId },
      })
      return { ok: true }
    }
  )

  // ── POST …/:recurringId/pay — the payment was made: record the expense, move on a month ──
  fastify.post<{ Params: { orgId: string; recurringId: string }; Body: unknown }>(
    '/orgs/:orgId/recurring-expenses/:recurringId/pay',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Mark the due payment paid: records an expense and schedules the next month',
        params: idParamsSchema,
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
      const { orgId, recurringId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(payRecurringSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const ref = db.doc(`${RECURRING(orgId)}/${recurringId}`)
      const preview = await ref.get()
      const scope = memberBranchScope(member)
      if (!preview.exists) return notFound(reply)
      const today = todayInOrgTime()
      const before = docToRecurring(recurringId, preview.data() ?? {}, today)
      if (scope && before.branchId !== scope) return notFound(reply)
      if (!before.active) {
        return reply.code(409).send({ error: 'This payment is paused', code: 'RECURRING_PAUSED' })
      }
      if (!(await checkCategory(db, orgId, before.categoryId, reply))) return

      const expenseRef = db.collection(EXPENSES(orgId)).doc()
      const paidOn = body.date ?? today
      const race = { lost: false }
      let expenseData: Record<string, unknown> = {}

      // Read and write in one step: of two clicks at once, only the first finds the cycle unpaid.
      await db.runTransaction(async (tx) => {
        const fresh = await tx.get(ref)
        const current = docToRecurring(recurringId, fresh.data() ?? {}, today)
        if (!fresh.exists || current.nextDueDate !== body.dueDate) {
          race.lost = true
          return
        }
        const now = new Date()
        expenseData = {
          amount: body.amount ?? current.amount,
          currency: current.currency,
          date: paidOn,
          categoryId: current.categoryId,
          branchId: current.branchId,
          paymentMethod: body.paymentMethod ?? current.paymentMethod,
          counterparty: current.counterparty,
          comment: body.comment || current.comment,
          receipt: null,
          recurringId,
          recurringDue: body.dueDate,
          createdBy: member.uid,
          createdAt: now,
          updatedAt: now,
        }
        tx.set(expenseRef, expenseData)
        tx.set(
          ref,
          {
            nextDueDate: nextDueAfter(current.nextDueDate, current.dayOfMonth),
            lastPaidFor: current.nextDueDate,
            lastPaidAt: paidOn,
            updatedAt: now,
          },
          { merge: true }
        )
      })
      if (race.lost) return alreadyHandled(reply)

      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: recurringId,
        action: 'expense.recurring_paid',
        actorId: member.uid,
        actorRole: 'org_admin',
        after: { dueDate: body.dueDate, expenseId: expenseRef.id, amount: expenseData.amount },
      })
      const updated = await ref.get()
      return reply.code(201).send({
        ok: true,
        expenseId: expenseRef.id,
        payment: docToRecurring(recurringId, updated.data() ?? {}, today),
      })
    }
  )

  // ── POST …/:recurringId/skip — this month is not paid, and not owed: move on ──
  fastify.post<{ Params: { orgId: string; recurringId: string }; Body: unknown }>(
    '/orgs/:orgId/recurring-expenses/:recurringId/skip',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Skip the due payment without recording an expense',
        params: idParamsSchema,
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
      const { orgId, recurringId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(skipRecurringSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const ref = db.doc(`${RECURRING(orgId)}/${recurringId}`)
      const preview = await ref.get()
      const scope = memberBranchScope(member)
      if (!preview.exists) return notFound(reply)
      const today = todayInOrgTime()
      if (scope && docToRecurring(recurringId, preview.data() ?? {}, today).branchId !== scope) {
        return notFound(reply)
      }

      const race = { lost: false }
      await db.runTransaction(async (tx) => {
        const fresh = await tx.get(ref)
        const current = docToRecurring(recurringId, fresh.data() ?? {}, today)
        if (!fresh.exists || current.nextDueDate !== body.dueDate) {
          race.lost = true
          return
        }
        tx.set(
          ref,
          {
            nextDueDate: nextDueAfter(current.nextDueDate, current.dayOfMonth),
            updatedAt: new Date(),
          },
          { merge: true }
        )
      })
      if (race.lost) return alreadyHandled(reply)

      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: recurringId,
        action: 'expense.recurring_skipped',
        actorId: member.uid,
        actorRole: 'org_admin',
        after: { dueDate: body.dueDate },
      })
      const updated = await ref.get()
      return { ok: true, payment: docToRecurring(recurringId, updated.data() ?? {}, today) }
    }
  )
}
