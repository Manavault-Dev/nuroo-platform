import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { z } from 'zod'
import { getFirestore } from '../../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgAdmin } from '../../../infrastructure/auth/rbac.js'
import { readBody } from '../../expenses/expenseHttp.js'
import { MANUAL_PAYMENT_METHODS } from '../invoicePayments.js'
import { getInvoice } from '../invoice.service.js'
import { isDay, todayInOrgTime } from '../invoiceReport.js'
import { writeAudit } from '../../../infrastructure/audit/audit.js'
import { notifyPaymentReceived } from '../paymentReceived.js'
import { remindDebtors } from './debtReminders.js'
import { adjustMonthSchema, amountField, MONTH_RE, setPlanSchema } from './feePlan.js'
import {
  acceptChildPayment,
  addExtraCharge,
  adjustChargeAmount,
  clearFeePlan,
  loadBoard,
  recordPastPayments,
  setFeePlan,
  setFeePlanForAll,
} from './boardService.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const WRITE_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } } as const

const orgParams = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string' } },
} as const
const childParams = {
  type: 'object',
  required: ['orgId', 'childId'],
  properties: { orgId: { type: 'string' }, childId: { type: 'string' } },
} as const

const acceptSchema = z
  .object({
    /** the month on screen: money pays off what was owed up to it */
    month: z.string().regex(MONTH_RE, { message: 'month must look like 2026-12' }),
    amount: z
      .number({ message: 'amount must be a number' })
      .finite()
      .positive({ message: 'amount must be greater than zero' })
      .max(1_000_000_000)
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, {
        message: 'amount can have at most two decimals',
      }),
    method: z.enum(MANUAL_PAYMENT_METHODS),
    date: z
      .string()
      .refine(isDay, { message: 'date must be written as YYYY-MM-DD' })
      .refine((d) => d >= '2000-01-01', { message: 'date is too far in the past' })
      .optional(),
    note: z.string().trim().max(500).nullish(),
  })
  .strict()

const pastPaymentsSchema = z
  .object({
    /** charges the plan already made that were paid earlier, each YYYY-MM */
    months: z
      .array(z.string().regex(MONTH_RE, { message: 'month must look like 2026-12' }))
      .max(120)
      .default([]),
    /** months written in by hand, with what was paid for each */
    entries: z
      .array(
        z
          .object({
            month: z.string().regex(MONTH_RE, { message: 'month must look like 2026-12' }),
            amount: amountField,
          })
          .strict()
      )
      .max(120)
      .default([]),
    method: z.enum(MANUAL_PAYMENT_METHODS),
  })
  .strict()
  .refine((b) => b.months.length + b.entries.length > 0, {
    message: 'choose at least one month',
    path: ['months'],
  })

const extraChargeSchema = z
  .object({
    /** one per form: a second click on the same form adds nothing */
    requestId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, { message: 'requestId is not valid' }),
    amount: amountField,
    description: z.string().trim().min(1, { message: 'say what it is for' }).max(200),
    /** an entry fee is told apart, so the child's profile can show it on its own */
    kind: z.enum(['entry_fee']).optional(),
    /** the day it is due; today when left out */
    dueDate: z
      .string()
      .refine(isDay, { message: 'dueDate must be written as YYYY-MM-DD' })
      .refine((d) => d >= '2000-01-01', { message: 'dueDate is too far in the past' })
      .optional(),
  })
  .strict()

const childNotFound = (reply: FastifyReply) =>
  reply.code(404).send({ error: 'Child not found', code: 'CHILD_NOT_FOUND' })

export const paymentBoardRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET /orgs/:orgId/payments/board — who owes what, for a month ──
  fastify.get<{ Params: { orgId: string }; Querystring: { month?: string; branchId?: string } }>(
    '/orgs/:orgId/payments/board',
    {
      schema: {
        tags: ['Payments'],
        summary:
          'The month board: each child with what is asked, paid and owed (organization admins)',
        params: orgParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const today = todayInOrgTime()
      const month = request.query.month ?? today.slice(0, 7)
      if (!MONTH_RE.test(month)) {
        return reply
          .code(400)
          .send({ error: 'month must look like 2026-12', code: 'INVALID_MONTH' })
      }
      const branch = memberBranchScope(member) ?? (request.query.branchId || null)
      const board = await loadBoard(getFirestore(), orgId, month, today, branch)
      return { ok: true, today, ...board }
    }
  )

  // ── POST /orgs/:orgId/children/:childId/payments — the family paid ──
  fastify.post<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/payments',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: "Record money a child's family paid; it clears the oldest debt first",
        params: childParams,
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
      const { orgId, childId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(acceptSchema, request.body, reply)
      if (!body) return

      const today = todayInOrgTime()
      const date = body.date ?? today
      if (date > today) {
        return reply
          .code(400)
          .send({ error: 'A payment cannot be dated in the future', code: 'DATE_IN_FUTURE' })
      }

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope) {
        const link = await db.doc(`organizations/${orgId}/children/${childId}`).get()
        if (!link.exists || (link.data()?.branchId ?? null) !== scope) return childNotFound(reply)
      }

      const result = await acceptChildPayment(
        db,
        orgId,
        childId,
        {
          upToMonth: body.month,
          amount: body.amount,
          method: body.method,
          date,
          note: body.note || null,
        },
        member.uid
      )
      if (result.ok === false) {
        return reply.code(result.code === 'NOTHING_OWED' ? 409 : 400).send({
          error:
            result.code === 'NOTHING_OWED'
              ? 'Nothing is owed by this child'
              : 'The amount is more than the child owes',
          code: result.code,
          debt: result.debt,
        })
      }
      if (result.received > 0) {
        await notifyPaymentReceived({
          orgId,
          parentId: result.parentId,
          childId,
          childName: result.childName,
          amount: result.received,
          stillOwed: result.debtLeft,
          key: `${childId}_${result.applied[result.applied.length - 1].invoiceId}_${Date.now()}`,
        })
      }
      return reply.code(201).send({ ok: true, applied: result.applied })
    }
  )

  // ── POST /orgs/:orgId/children/:childId/payments/history — months paid before the system ──
  fastify.post<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/payments/history',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: 'Mark months as paid for money received before the center used the system',
        params: childParams,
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
      const { orgId, childId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(pastPaymentsSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope) {
        const link = await db.doc(`organizations/${orgId}/children/${childId}`).get()
        if (!link.exists || (link.data()?.branchId ?? null) !== scope) return childNotFound(reply)
      }

      const result = await recordPastPayments(
        db,
        orgId,
        childId,
        {
          months: body.months ?? [],
          entries: (body.entries ?? []).map((e) => ({
            month: e.month as string,
            amount: e.amount as number,
          })),
          method: body.method,
        },
        member.uid,
        todayInOrgTime()
      )
      if (result.ok === false) {
        if (result.code === 'NOT_FOUND') return childNotFound(reply)
        return reply
          .code(409)
          .send({ error: 'Set a monthly plan for this child first', code: 'NO_PLAN' })
      }
      if (result.paid.length > 0) {
        writeAudit({
          db,
          orgId,
          entityType: 'child',
          entityId: childId,
          action: 'payments.past_months_marked_paid',
          actorId: member.uid,
          actorRole: 'org_admin',
          after: {
            months: result.paid.map((p) => p.month),
            amount: result.paid.reduce((sum, p) => sum + p.amount, 0),
            method: body.method,
          },
        })
      }
      return reply.code(201).send({ ok: true, paid: result.paid, skipped: result.skipped })
    }
  )

  // ── PATCH /orgs/:orgId/invoices/:invoiceId/amount — change what one month asks ──
  fastify.patch<{ Params: { orgId: string; invoiceId: string }; Body: unknown }>(
    '/orgs/:orgId/invoices/:invoiceId/amount',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: 'Change the amount one month asks of a child; 0 means not charged this month',
        params: {
          type: 'object',
          required: ['orgId', 'invoiceId'],
          properties: { orgId: { type: 'string' }, invoiceId: { type: 'string' } },
        },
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
      const { orgId, invoiceId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(adjustMonthSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope) {
        const existing = await getInvoice(db, orgId, invoiceId)
        if (!existing || (existing.branchId ?? null) !== scope) {
          return reply.code(404).send({ error: 'Invoice not found', code: 'INVOICE_NOT_FOUND' })
        }
      }

      const result = await adjustChargeAmount(
        db,
        orgId,
        invoiceId,
        body.amount,
        body.note || null,
        member.uid,
        todayInOrgTime()
      )
      if (result.ok === false) {
        const map = {
          NOT_FOUND: [404, 'Invoice not found'],
          NOT_ADJUSTABLE: [409, 'This charge cannot be changed'],
          HAS_FINIK_LINK: [
            409,
            'This invoice has a Finik payment link, so its amount cannot be changed',
          ],
          BELOW_PAID: [400, 'The amount cannot be less than what was already paid'],
        } as const
        const [status, error] = map[result.code]
        return reply.code(status).send({ error, code: result.code, paid: result.paid })
      }
      return { ok: true, invoice: result.invoice }
    }
  )

  // ── PUT /orgs/:orgId/children/:childId/fee — how much a month, and which day ──
  fastify.put<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/fee',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: 'Set what a child pays each month and the day it is due',
        params: childParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(setPlanSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope) {
        const link = await db.doc(`organizations/${orgId}/children/${childId}`).get()
        if (!link.exists || (link.data()?.branchId ?? null) !== scope) return childNotFound(reply)
      }
      const from = body.from ?? todayInOrgTime().slice(0, 7)
      const result = await setFeePlan(
        db,
        orgId,
        childId,
        { amount: body.amount, dueDay: body.dueDay, from },
        member.uid
      )
      if (result === 'NOT_FOUND') return childNotFound(reply)
      return { ok: true, plan: { amount: body.amount, dueDay: body.dueDay, from } }
    }
  )

  // ── PUT /orgs/:orgId/payments/fee — the same plan for every child who has none ──
  fastify.put<{ Params: { orgId: string }; Body: unknown }>(
    '/orgs/:orgId/payments/fee',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      schema: {
        tags: ['Payments'],
        summary: 'Give every child without a plan the same monthly plan (organization admins)',
        params: orgParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(setPlanSchema, request.body, reply)
      if (!body) return

      const from = body.from ?? todayInOrgTime().slice(0, 7)
      const count = await setFeePlanForAll(
        getFirestore(),
        orgId,
        { amount: body.amount, dueDay: body.dueDay, from },
        memberBranchScope(member),
        member.uid
      )
      return { ok: true, count }
    }
  )

  // ── POST /orgs/:orgId/children/:childId/charges — something owed besides the plan ──
  fastify.post<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/charges',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: 'Add a one-time charge for a child: a trip, a uniform (organization admins)',
        params: childParams,
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(extraChargeSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope) {
        const link = await db.doc(`organizations/${orgId}/children/${childId}`).get()
        if (!link.exists || (link.data()?.branchId ?? null) !== scope) return childNotFound(reply)
      }
      const result = await addExtraCharge(
        db,
        orgId,
        childId,
        {
          requestId: body.requestId,
          amount: body.amount,
          description: body.description,
          kind: body.kind,
          dueDate: body.dueDate ?? todayInOrgTime(),
        },
        member.uid
      )
      if (result.ok === false) return childNotFound(reply)
      return reply
        .code(result.duplicate ? 200 : 201)
        .send({ ok: true, invoiceId: result.invoiceId })
    }
  )

  // ── DELETE /orgs/:orgId/children/:childId/fee — stop charging ──
  fastify.delete<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/fee',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: 'Stop charging a child each month (what was charged stays)',
        params: childParams,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope) {
        const link = await db.doc(`organizations/${orgId}/children/${childId}`).get()
        if (!link.exists || (link.data()?.branchId ?? null) !== scope) return childNotFound(reply)
      }
      if (!(await clearFeePlan(db, orgId, childId))) return childNotFound(reply)
      return { ok: true }
    }
  )

  // ── POST /orgs/:orgId/payments/remind — remind the families who are behind ──
  fastify.post<{ Params: { orgId: string } }>(
    '/orgs/:orgId/payments/remind',
    {
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
      schema: {
        tags: ['Payments'],
        summary:
          'Send the parents of children who are behind a reminder in the app (organization admins)',
        params: orgParams,
        response: { 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const result = await remindDebtors(db, orgId, todayInOrgTime(), memberBranchScope(member))
      if (result.sent > 0) {
        writeAudit({
          db,
          orgId,
          entityType: 'organization',
          entityId: orgId,
          action: 'payments.debt_reminders_sent',
          actorId: member.uid,
          actorRole: 'org_admin',
          after: { ...result },
        })
      }
      return { ok: true, ...result }
    }
  )
}
