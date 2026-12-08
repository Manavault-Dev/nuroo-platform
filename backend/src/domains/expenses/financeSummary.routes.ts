import type { Firestore } from 'firebase-admin/firestore'
import type { FastifyPluginAsync } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { isExportLang, parsePeriod } from '../payments/invoiceReport.js'
import { loadInvoicesForPeriod } from '../payments/invoiceReport.routes.js'
import {
  incomeEvents,
  loadLedgerPayments,
  type IncomeEvent,
  type RefundEvent,
} from '../payments/incomeLedger.js'
import type { InvoiceDoc } from '../payments/invoice.service.js'
import {
  docToExpense,
  EXPENSE_CURRENCY,
  type CategoryDoc,
  type ExpenseDoc,
} from './expenseModel.js'
import { EXPENSES, authorNames, ensureCategories, loadCategories } from './expenseStore.js'
import { errorSchema, orgParamsSchema } from './expenseHttp.js'
import { buildFinanceSummary, previousPeriod, type FinanceSummary } from './financeSummary.js'
import {
  buildExpensesCsv,
  buildJournalCsv,
  buildReportWorkbook,
  journalRows,
  type ExpenseExportRow,
  type JournalRow,
} from './financeExport.js'
import { MAX_EXPENSES } from './expenses.routes.js'

const PERIOD_ERRORS = {
  invalid_date: 'Dates must be written as YYYY-MM-DD',
  reversed: 'The start date is after the end date',
  too_long: 'A period can be at most one year',
} as const

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

interface ReportQuery {
  from?: string
  to?: string
  branchId?: string
  categoryId?: string
  format?: string
  lang?: string
}

interface ReportData {
  /** money received (payments of every kind) and refunds, for this period and the one before */
  received: IncomeEvent[]
  refunds: RefundEvent[]
  expenses: ExpenseDoc[]
  categories: CategoryDoc[]
}

/**
 * Everything a report needs for the period and the one before it, for one branch or all.
 * Returns null when a period holds more records than can be added up exactly: a total made
 * from a cut-off list would be wrong without saying so.
 */
async function loadReportData(
  db: Firestore,
  orgId: string,
  from: string,
  to: string,
  branch: string | undefined
): Promise<ReportData | null> {
  const before = previousPeriod(from, to)
  const [now, prev, ledger, expenseSnap] = await Promise.all([
    loadInvoicesForPeriod(db, orgId, from, to),
    loadInvoicesForPeriod(db, orgId, before.from, before.to),
    loadLedgerPayments(db, orgId, before.from, to),
    db
      .collection(EXPENSES(orgId))
      .where('date', '>=', before.from)
      .where('date', '<=', to)
      .limit(MAX_EXPENSES + 1)
      .get(),
  ])
  if (
    now.truncated ||
    prev.truncated ||
    ledger.truncated ||
    expenseSnap.docs.length > MAX_EXPENSES
  ) {
    return null
  }

  const byId = new Map<string, InvoiceDoc>()
  for (const invoice of [...now.invoices, ...prev.invoices]) byId.set(invoice.id, invoice)
  const inBranch = (id: string | null | undefined) => (branch ? (id ?? null) === branch : true)

  const income = incomeEvents({
    invoices: [...byId.values()],
    payments: ledger.payments,
    from: before.from,
    to,
  })

  await ensureCategories(db, orgId)
  return {
    received: income.received.filter((e) => inBranch(e.branchId)),
    refunds: income.refunds.filter((r) => inBranch(r.branchId)),
    expenses: expenseSnap.docs
      .map((d) => docToExpense(d.id, d.data()))
      .filter((e) => inBranch(e.branchId)),
    categories: await loadCategories(db, orgId),
  }
}

const TOO_LARGE = {
  error: 'Too many records in this period to add up — choose a shorter one',
  code: 'PERIOD_TOO_LARGE',
} as const

async function inChunks<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))))
  }
  return out
}

/** Names for the file: the category, the branch and who entered each expense. */
async function nameRows(
  db: Firestore,
  orgId: string,
  expenses: ExpenseDoc[],
  categories: CategoryDoc[]
): Promise<ExpenseExportRow[]> {
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const branchSnap = await db.collection(`organizations/${orgId}/branches`).get()
  const branchNames = new Map(branchSnap.docs.map((b) => [b.id, String(b.data().name ?? '')]))

  const authors = await authorNames(
    db,
    expenses.map((e) => e.createdBy)
  )

  return expenses.map((expense) => {
    const category = categoryById.get(expense.categoryId)
    return {
      expense,
      categoryName: category?.name ?? '',
      kind: category?.kind ?? 'operating',
      branchName: expense.branchId ? (branchNames.get(expense.branchId) ?? '') : '',
      authorName: authors.get(expense.createdBy) ?? '',
    }
  })
}

/** The payments and refunds of the period, as rows with the names of the child and who entered them. */
async function journalFor(
  db: Firestore,
  orgId: string,
  data: ReportData,
  from: string,
  to: string
): Promise<JournalRow[]> {
  const received = data.received.filter((e) => e.date >= from && e.date <= to)
  const refunds = data.refunds.filter((r) => r.date >= from && r.date <= to)

  const childIds = [...new Set([...received, ...refunds].map((e) => e.childId).filter(Boolean))]
  const childNames = new Map<string, string>()
  await inChunks(childIds, 25, async (id) => {
    const d = (await db.doc(`organizations/${orgId}/children/${id}`).get()).data()
    let name = String(d?.name ?? d?.childName ?? '')
    if (!name) {
      // A child deleted from the archive is gone; its charges keep the name.
      const charge = await db
        .collection(`organizations/${orgId}/invoices`)
        .where('childId', '==', id)
        .limit(1)
        .get()
      name = String(charge.docs[0]?.data().childName ?? '')
    }
    childNames.set(id, name)
  })

  const authors = await authorNames(
    db,
    received.map((e) => e.recordedBy ?? '')
  )

  const branchSnap = await db.collection(`organizations/${orgId}/branches`).get()
  const branches = new Map(branchSnap.docs.map((b) => [b.id, String(b.data().name ?? '')]))

  return journalRows(received, refunds, {
    child: (id) => childNames.get(id) ?? '',
    branch: (id) => (id ? (branches.get(id) ?? '') : ''),
    author: (uid) => (uid ? (authors.get(uid) ?? '') : ''),
  })
}

export const financeSummaryRoutes: FastifyPluginAsync = async (fastify) => {
  // ── GET /orgs/:orgId/finance/summary — income, expenses, ПиУ and ДДС for a period ──
  fastify.get<{ Params: { orgId: string }; Querystring: ReportQuery }>(
    '/orgs/:orgId/finance/summary',
    {
      schema: {
        tags: ['Expenses'],
        summary: 'Income, expenses, profit and cash flow for a period, against the one before',
        params: orgParamsSchema,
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
      const branch = memberBranchScope(member) ?? (q.branchId || undefined)
      const data = await loadReportData(getFirestore(), orgId, period.from, period.to, branch)
      if (!data) return reply.code(422).send(TOO_LARGE)

      const summary: FinanceSummary = buildFinanceSummary(data, period.from, period.to)
      return { ok: true, currency: EXPENSE_CURRENCY, summary }
    }
  )

  // ── GET /orgs/:orgId/expenses/export — the expenses of a period as .csv or .xlsx ──
  fastify.get<{ Params: { orgId: string }; Querystring: ReportQuery }>(
    '/orgs/:orgId/expenses/export',
    {
      schema: {
        tags: ['Expenses'],
        summary:
          'Download the expenses of a period as a spreadsheet (csv, or xlsx with the statements)',
        params: orgParamsSchema,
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
      if (q.format !== undefined && q.format !== 'csv' && q.format !== 'xlsx') {
        return reply
          .code(400)
          .send({ error: 'format must be "csv" or "xlsx"', code: 'INVALID_FORMAT' })
      }
      const format = q.format ?? 'csv'
      const lang = isExportLang(q.lang) ? q.lang : 'ru'
      const branch = memberBranchScope(member) ?? (q.branchId || undefined)

      const db = getFirestore()
      const data = await loadReportData(db, orgId, period.from, period.to, branch)
      if (!data) return reply.code(422).send(TOO_LARGE)

      const chosen = data.expenses
        .filter((e) => e.date >= period.from && e.date <= period.to)
        .filter((e) => (q.categoryId ? e.categoryId === q.categoryId : true))
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
        )
      const rows = await nameRows(db, orgId, chosen, data.categories)

      const base = `nuroo-expenses_${period.from}_${period.to}`
      reply.header('Cache-Control', 'no-store')
      if (format === 'xlsx') {
        const summary = buildFinanceSummary(data, period.from, period.to)
        const journal = await journalFor(db, orgId, data, period.from, period.to)
        return reply
          .header('Content-Type', XLSX_TYPE)
          .header('Content-Disposition', `attachment; filename="${base}.xlsx"`)
          .send(buildReportWorkbook(rows, summary, lang, journal))
      }
      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="${base}.csv"`)
        .send(buildExpensesCsv(rows, lang))
    }
  )

  // ── GET /orgs/:orgId/payments/export — the journal of payments of a period, as .csv ──
  fastify.get<{ Params: { orgId: string }; Querystring: ReportQuery }>(
    '/orgs/:orgId/payments/export',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Download the journal of payments and refunds of a period (organization admins)',
        params: orgParamsSchema,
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
      const lang = isExportLang(q.lang) ? q.lang : 'ru'
      const branch = memberBranchScope(member) ?? (q.branchId || undefined)

      const db = getFirestore()
      const data = await loadReportData(db, orgId, period.from, period.to, branch)
      if (!data) return reply.code(422).send(TOO_LARGE)

      const rows = await journalFor(db, orgId, data, period.from, period.to)
      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header(
          'Content-Disposition',
          `attachment; filename="nuroo-payments_${period.from}_${period.to}.csv"`
        )
        .header('Cache-Control', 'no-store')
        .send(buildJournalCsv(rows, lang))
    }
  )
}
