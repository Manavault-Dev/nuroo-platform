import type { Firestore } from 'firebase-admin/firestore'
import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { requireOrgAdmin, memberBranchScope } from '../../infrastructure/auth/rbac.js'
import { incomeEvents, loadInvoicesById, loadLedgerPayments } from './incomeLedger.js'
import { pickStoredProfileName } from '../children/children.service.js'
import { docToInvoice, type InvoiceDoc } from './invoice.service.js'
import { isInvoiceSourceType, type InvoiceSourceType } from './invoiceSource.js'
import {
  buildInvoicesCsv,
  isExportLang,
  parsePeriod,
  periodBounds,
  summarizeInvoices,
  todayInOrgTime,
  type ExportRow,
} from './invoiceReport.js'

/** More invoices than this in one period: ask for a shorter one rather than cut the list. */
const MAX_INVOICES = 5000

const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

const PERIOD_ERRORS = {
  invalid_date: 'Dates must be written as YYYY-MM-DD',
  reversed: 'The start date is after the end date',
  too_long: 'A period can be at most one year',
} as const

/**
 * Every invoice that matters for a period: those that fall due in it, and those that were
 * paid in it. `truncated` says the period had more than the limit.
 */
export async function loadInvoicesForPeriod(
  db: Firestore,
  orgId: string,
  from: string,
  to: string
): Promise<{ invoices: InvoiceDoc[]; truncated: boolean }> {
  const { start, end } = periodBounds(from, to)
  const base = db.collection(`organizations/${orgId}/invoices`)
  // dueDate is a "YYYY-MM-DD" text, paidAt a timestamp: each range uses its own simple index.
  const [due, paid, refunded] = await Promise.all([
    base
      .where('dueDate', '>=', from)
      .where('dueDate', '<=', to)
      .limit(MAX_INVOICES + 1)
      .get(),
    base
      .where('paidAt', '>=', start)
      .where('paidAt', '<=', end)
      .limit(MAX_INVOICES + 1)
      .get(),
    // paid earlier, refunded in this period: the refund belongs to this period's report
    base
      .where('lastRefundAt', '>=', start)
      .where('lastRefundAt', '<=', end)
      .limit(MAX_INVOICES + 1)
      .get(),
  ])
  const byId = new Map<string, InvoiceDoc>()
  for (const doc of [...due.docs, ...paid.docs, ...refunded.docs])
    byId.set(doc.id, docToInvoice(doc))
  return {
    invoices: [...byId.values()],
    truncated:
      due.docs.length > MAX_INVOICES ||
      paid.docs.length > MAX_INVOICES ||
      refunded.docs.length > MAX_INVOICES,
  }
}

async function inChunks<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))))
  }
  return out
}

/** Names for the file: the child and the parent as people know them, and the branch. */
export async function nameRows(
  db: Firestore,
  orgId: string,
  invoices: InvoiceDoc[]
): Promise<ExportRow[]> {
  const childIds = [...new Set(invoices.map((i) => i.childId).filter(Boolean))]
  const parentIds = [...new Set(invoices.map((i) => i.parentId).filter(Boolean))]

  const childNames = new Map<string, string>()
  await inChunks(childIds, 25, async (id) => {
    const link = await db.doc(`organizations/${orgId}/children/${id}`).get()
    let name = pickStoredProfileName(link.data())
    if (!name) {
      const own = await db.doc(`children/${id}`).get()
      name = pickStoredProfileName(own.data())
    }
    childNames.set(id, name ?? '')
  })

  const parentNames = new Map<string, string>()
  await inChunks(parentIds, 25, async (id) => {
    const snap = await db.doc(`users/${id}`).get()
    const d = snap.data()
    const name = d?.name || d?.fullName || d?.displayName || (d?.email ? String(d.email) : '')
    parentNames.set(id, String(name ?? ''))
  })

  const branchSnap = await db.collection(`organizations/${orgId}/branches`).get()
  const branchNames = new Map(branchSnap.docs.map((b) => [b.id, String(b.data().name ?? '')]))

  return invoices.map((invoice) => ({
    invoice,
    // a child deleted from the archive is gone; its charges keep the name
    childName: childNames.get(invoice.childId) || invoice.childName || '',
    parentName: parentNames.get(invoice.parentId) ?? '',
    branchName: invoice.branchId ? (branchNames.get(invoice.branchId) ?? '') : '',
  }))
}

interface PeriodQuery {
  from?: string
  to?: string
  branchId?: string
  sourceType?: string
  status?: string
  basis?: string
  lang?: string
}

export const invoiceReportRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET /orgs/:orgId/invoices/summary — received, expected, overdue for a period ──
  fastify.get<{ Params: { orgId: string }; Querystring: PeriodQuery }>(
    '/orgs/:orgId/invoices/summary',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Received, expected and overdue money for a period (organization admins)',
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const period = parsePeriod(request.query.from, request.query.to)
      if (period.ok === false) {
        return reply.code(400).send({ error: PERIOD_ERRORS[period.reason], code: 'INVALID_PERIOD' })
      }

      const db = getFirestore()
      const { invoices, truncated } = await loadInvoicesForPeriod(db, orgId, period.from, period.to)
      const ledger = await loadLedgerPayments(db, orgId, period.from, period.to)
      const branch = memberBranchScope(member) ?? request.query.branchId

      // Every payment counts, wherever its invoice falls due: fetch the invoices it is for.
      const have = new Set(invoices.map((i) => i.id))
      const income = incomeEvents({
        invoices,
        payments: ledger.payments,
        from: period.from,
        to: period.to,
      })
      const missing = [...new Set(income.received.map((e) => e.invoiceId))].filter(
        (id) => !have.has(id)
      )
      const all = [...invoices, ...(await loadInvoicesById(db, orgId, missing))]

      const inBranch = (id: string | null | undefined) => (branch ? (id ?? null) === branch : true)
      const scoped = all.filter((i) => inBranch(i.branchId))

      return {
        ok: true,
        truncated: truncated || ledger.truncated,
        summary: summarizeInvoices(
          scoped,
          { from: period.from, to: period.to, today: todayInOrgTime() },
          {
            received: income.received.filter((e) => inBranch(e.branchId)),
            refunds: income.refunds.filter((r) => inBranch(r.branchId)),
          }
        ),
      }
    }
  )

  // ── GET /orgs/:orgId/invoices/export — the invoices of a period as a CSV file ──
  fastify.get<{ Params: { orgId: string }; Querystring: PeriodQuery }>(
    '/orgs/:orgId/invoices/export',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Download the invoices of a period as a spreadsheet file (organization admins)',
        response: { 400: errorSchema, 401: errorSchema, 403: errorSchema, 422: errorSchema },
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
      if (q.sourceType !== undefined && !isInvoiceSourceType(q.sourceType)) {
        return reply.code(400).send({ error: 'Unknown sourceType', code: 'INVALID_SOURCE_TYPE' })
      }
      if (q.basis !== undefined && q.basis !== 'due' && q.basis !== 'paid') {
        return reply
          .code(400)
          .send({ error: 'basis must be "due" or "paid"', code: 'INVALID_BASIS' })
      }

      const db = getFirestore()
      const { invoices, truncated } = await loadInvoicesForPeriod(db, orgId, period.from, period.to)
      if (truncated) {
        return reply.code(422).send({
          error: `More than ${MAX_INVOICES} invoices in this period — choose a shorter one`,
          code: 'PERIOD_TOO_LARGE',
        })
      }

      const { start, end } = periodBounds(period.from, period.to)
      const basis = q.basis ?? 'due'
      const branch = memberBranchScope(member) ?? q.branchId
      const sourceType = q.sourceType as InvoiceSourceType | undefined

      const chosen = invoices
        .filter((i) =>
          basis === 'paid'
            ? !!i.paidAt &&
              i.paidAt.getTime() >= start.getTime() &&
              i.paidAt.getTime() <= end.getTime()
            : !!i.dueDate && i.dueDate >= period.from && i.dueDate <= period.to
        )
        .filter((i) => (branch ? (i.branchId ?? null) === branch : true))
        .filter((i) => (sourceType ? i.sourceType === sourceType : true))
        .filter((i) => (q.status ? i.status === q.status : true))
        .sort(
          (a, b) =>
            (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
            a.createdAt.getTime() - b.createdAt.getTime()
        )

      const lang = isExportLang(q.lang) ? q.lang : 'ru'
      const csv = buildInvoicesCsv(await nameRows(db, orgId, chosen), lang)

      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header(
          'Content-Disposition',
          `attachment; filename="nuroo-invoices_${period.from}_${period.to}.csv"`
        )
        .header('Cache-Control', 'no-store')
        .send(csv)
    }
  )
}
