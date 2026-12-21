import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { z } from 'zod'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { readBody } from '../expenses/expenseHttp.js'
import { getInvoice } from './invoice.service.js'
import {
  MANUAL_PAYMENT_METHODS,
  paymentStateOf,
  remainingOf,
  type LedgerPayment,
} from './invoicePayments.js'
import { notifyPaymentReceived } from './paymentReceived.js'
import {
  listInvoicePayments,
  recordManualPayment,
  voidManualPayment,
} from './invoicePayments.service.js'
import { isDay, todayInOrgTime } from './invoiceReport.js'

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const WRITE_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } } as const

const recordSchema = z
  .object({
    amount: z
      .number({ message: 'amount must be a number' })
      .finite()
      .positive({ message: 'amount must be greater than zero' })
      .max(1_000_000_000)
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, {
        message: 'amount can have at most two decimals',
      }),
    method: z.enum(MANUAL_PAYMENT_METHODS),
    /** the day the money came in; today when left out */
    date: z
      .string()
      .refine(isDay, { message: 'date must be written as YYYY-MM-DD' })
      .refine((d) => d >= '2000-01-01', { message: 'date is too far in the past' })
      .optional(),
    note: z.string().trim().max(500).nullish(),
  })
  .strict()

const voidSchema = z
  .object({
    reason: z.string().trim().min(3, { message: 'say why the payment is taken back' }).max(500),
  })
  .strict()

const invoiceParams = {
  type: 'object',
  required: ['orgId', 'invoiceId'],
  properties: { orgId: { type: 'string' }, invoiceId: { type: 'string' } },
} as const

const REFUSALS: Record<string, { status: number; error: string }> = {
  NOT_FOUND: { status: 404, error: 'Invoice not found' },
  NOT_OWED: { status: 409, error: 'This invoice is already paid or closed' },
  SOURCE_NOT_SUPPORTED: {
    status: 409,
    error: 'A booking, course or ticket is paid online; it cannot be marked paid by hand',
  },
  EXCEEDS_REMAINING: { status: 400, error: 'The amount is more than is still owed' },
}

const notFound = (reply: FastifyReply) =>
  reply.code(404).send({ error: 'Invoice not found', code: 'INVOICE_NOT_FOUND' })

/** What the screen needs to know about an invoice after its payments changed. */
function invoiceView(invoice: Awaited<ReturnType<typeof getInvoice>>, today: string) {
  if (!invoice) return null
  return { ...invoice, paymentState: paymentStateOf(invoice, today) }
}

export const invoicePaymentsRoutes: FastifyPluginAsync = async (fastify) => {
  // ── POST /orgs/:orgId/invoices/:invoiceId/payments — money received, by hand ──
  fastify.post<{ Params: { orgId: string; invoiceId: string }; Body: unknown }>(
    '/orgs/:orgId/invoices/:invoiceId/payments',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary:
          'Record a payment received for an invoice: cash, transfer, card (organization admins)',
        params: invoiceParams,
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
      const body = readBody(recordSchema, request.body, reply)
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
        const existing = await getInvoice(db, orgId, invoiceId)
        if (!existing || (existing.branchId ?? null) !== scope) return notFound(reply)
      }

      const result = await recordManualPayment(
        db,
        orgId,
        invoiceId,
        { amount: body.amount, method: body.method, date, note: body.note || null },
        member.uid
      )
      if (result.ok === false) {
        const refusal = REFUSALS[result.code]
        return reply.code(refusal.status).send({
          error: refusal.error,
          code: result.code,
          remaining: result.remaining,
        })
      }
      await notifyPaymentReceived({
        orgId,
        parentId: result.invoice.parentId,
        childId: result.invoice.childId,
        childName: result.invoice.childName,
        amount: result.payment.amount,
        currency: result.invoice.currency,
        stillOwed: remainingOf(result.invoice),
        key: result.payment.id,
      })
      return reply.code(201).send({
        ok: true,
        payment: result.payment,
        invoice: invoiceView(result.invoice, today),
      })
    }
  )

  // ── GET /orgs/:orgId/invoices/:invoiceId/payments — what was paid, and how ──
  fastify.get<{ Params: { orgId: string; invoiceId: string } }>(
    '/orgs/:orgId/invoices/:invoiceId/payments',
    {
      schema: {
        tags: ['Payments'],
        summary: 'The payments recorded for an invoice (organization admins)',
        params: invoiceParams,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, invoiceId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const invoice = await getInvoice(db, orgId, invoiceId)
      const scope = memberBranchScope(member)
      if (!invoice || (scope && (invoice.branchId ?? null) !== scope)) return notFound(reply)

      let payments: LedgerPayment[] = await listInvoicePayments(db, orgId, invoiceId)
      // An invoice Finik had paid before payments were recorded one by one has no row of its
      // own: show it as the one payment it was.
      if (payments.length === 0 && !invoice.ledger && invoice.status === 'paid' && invoice.paidAt) {
        payments = [
          {
            id: `legacy_${invoiceId}`,
            invoiceId,
            childId: invoice.childId,
            parentId: invoice.parentId,
            amount: invoice.amount,
            currency: invoice.currency,
            method: 'finik',
            date: todayInOrgTime(invoice.paidAt),
            branchId: invoice.branchId ?? null,
            note: null,
            recordedBy: 'provider',
            source: 'provider',
            transactionId: invoice.providerPaymentId ?? null,
            voided: false,
            voidedBy: null,
            voidReason: null,
            createdAt: invoice.paidAt.toISOString(),
          },
        ]
      }
      return { ok: true, payments, invoice: invoiceView(invoice, todayInOrgTime()) }
    }
  )

  // ── POST /orgs/:orgId/payments/:paymentId/void — a mistake: take the payment back ──
  fastify.post<{ Params: { orgId: string; paymentId: string }; Body: unknown }>(
    '/orgs/:orgId/payments/:paymentId/void',
    {
      config: WRITE_LIMIT,
      schema: {
        tags: ['Payments'],
        summary: 'Take back a payment recorded by hand, with the reason (organization admins)',
        params: {
          type: 'object',
          required: ['orgId', 'paymentId'],
          properties: { orgId: { type: 'string' }, paymentId: { type: 'string' } },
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
      const { orgId, paymentId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return
      const body = readBody(voidSchema, request.body, reply)
      if (!body) return

      const db = getFirestore()
      const scope = memberBranchScope(member)
      if (scope) {
        const row = await db.doc(`organizations/${orgId}/payments/${paymentId}`).get()
        if (!row.exists || (row.data()?.branchId ?? null) !== scope) {
          return reply.code(404).send({ error: 'Payment not found', code: 'PAYMENT_NOT_FOUND' })
        }
      }

      const today = todayInOrgTime()
      const result = await voidManualPayment(db, orgId, paymentId, body.reason, member.uid, today)
      if (result.ok === false) {
        const map = {
          NOT_FOUND: [404, 'Payment not found'],
          NOT_MANUAL: [
            409,
            'A payment made through Finik is returned with a refund, not taken back',
          ],
          ALREADY_VOIDED: [409, 'This payment was already taken back'],
          HAS_REFUNDS: [409, 'Money was already refunded on this invoice; undo the refund first'],
        } as const
        const [status, error] = map[result.code]
        return reply.code(status).send({ error, code: result.code })
      }
      return { ok: true, payment: result.payment, invoice: invoiceView(result.invoice, today) }
    }
  )
}
