/**
 * The files an accountant takes away: the list of expenses as a .csv, and a workbook (.xlsx)
 * with the list, the categories, the months and the two statements.
 *
 * Built from data already loaded, so it is tested without a database. Numbers go into the
 * workbook as numbers (a spreadsheet can add them up); text that a spreadsheet could read as
 * a formula is quoted, as in the invoice export.
 */
import { utils, write } from 'xlsx'
import { csvCell, formatAmount, formatDay, type ExportLang } from '../payments/invoiceReport.js'
import type { CategoryKind, ExpenseDoc } from './expenseModel.js'
import type { IncomeEvent, RefundEvent } from '../payments/incomeLedger.js'
import type { PaymentMethod } from '../payments/invoicePayments.js'
import type { FinanceSummary } from './financeSummary.js'

export interface ExpenseExportRow {
  expense: ExpenseDoc
  categoryName: string
  kind: CategoryKind
  branchName: string
  authorName: string
}

const COLUMNS: Record<ExportLang, string[]> = {
  ru: [
    'Дата',
    'Категория',
    'Тип расхода',
    'Сумма',
    'Валюта',
    'Способ оплаты',
    'Поставщик или получатель',
    'Комментарий',
    'Филиал',
    'Чек или документ',
    'Автор записи',
  ],
  en: [
    'Date',
    'Category',
    'Expense type',
    'Amount',
    'Currency',
    'Payment method',
    'Supplier or recipient',
    'Comment',
    'Branch',
    'Receipt or document',
    'Entered by',
  ],
}

const METHODS: Record<ExportLang, Record<string, string>> = {
  ru: {
    cash: 'Наличные',
    card: 'Карта',
    bank_transfer: 'Банковский перевод',
    online: 'Онлайн-платёж',
    other: 'Другое',
  },
  en: {
    cash: 'Cash',
    card: 'Card',
    bank_transfer: 'Bank transfer',
    online: 'Online payment',
    other: 'Other',
  },
}

const KINDS: Record<ExportLang, Record<CategoryKind, string>> = {
  ru: { operating: 'Операционный', capital: 'Капитальный' },
  en: { operating: 'Operating', capital: 'Capital' },
}

const YES_NO: Record<ExportLang, [string, string]> = { ru: ['Да', 'Нет'], en: ['Yes', 'No'] }

const BOM = '﻿' // tells Excel the file is UTF-8, or Cyrillic turns into garbage
const DELIMITER = ';' // what Russian-language Excel expects in a .csv
const EOL = '\r\n'

/** Text a spreadsheet must not run as a formula. */
export const safeText = (value: string): string =>
  /^[=+\-@\t\r]/.test(value) ? `'${value}` : value

function detailCells(row: ExpenseExportRow, lang: ExportLang): Array<string | number> {
  const { expense } = row
  return [
    formatDay(expense.date),
    row.categoryName,
    KINDS[lang][row.kind],
    expense.amount,
    expense.currency,
    METHODS[lang][expense.paymentMethod] ?? expense.paymentMethod,
    expense.counterparty ?? '',
    expense.comment ?? '',
    row.branchName,
    expense.receipt ? YES_NO[lang][0] : YES_NO[lang][1],
    row.authorName,
  ]
}

export function buildExpensesCsv(rows: ExpenseExportRow[], lang: ExportLang): string {
  const line = (cells: Array<string | number>) =>
    cells
      .map((c) => (typeof c === 'number' ? formatAmount(c, lang) : csvCell(c, DELIMITER)))
      .join(DELIMITER)
  return BOM + [line(COLUMNS[lang]), ...rows.map((r) => line(detailCells(r, lang)))].join(EOL) + EOL
}

const SHEETS: Record<
  ExportLang,
  { expenses: string; categories: string; months: string; totals: string; payments: string }
> = {
  ru: {
    expenses: 'Расходы',
    categories: 'По категориям',
    months: 'По месяцам',
    totals: 'Итоги',
    payments: 'Оплаты',
  },
  en: {
    expenses: 'Expenses',
    categories: 'By category',
    months: 'By month',
    totals: 'Summary',
    payments: 'Payments',
  },
}

const LABELS = {
  ru: {
    indicator: 'Показатель',
    period: 'Период',
    previous: 'Предыдущий период',
    change: 'Изменение',
    pnl: 'Отчёт о прибылях и убытках (ПиУ)',
    cashflow: 'Отчёт о движении денежных средств (ДДС)',
    received: 'Получено от родителей',
    ofWhich: 'в том числе',
    refunded: 'Возвраты',
    revenue: 'Выручка за вычетом возвратов',
    operating: 'Операционные расходы',
    operatingProfit: 'Операционная прибыль',
    capital: 'Капитальные вложения',
    inflow: 'Поступления',
    outflowOperating: 'Платежи: операционные расходы',
    outflowCapital: 'Платежи: капитальные вложения',
    netCashFlow: 'Чистый денежный поток',
    category: 'Категория',
    kind: 'Тип расхода',
    amount: 'Сумма',
    share: 'Доля, %',
    entries: 'Записей',
    month: 'Месяц',
    income: 'Доход',
    profit: 'Операционная прибыль',
    basis: 'Деньги учитываются в день оплаты (кассовый метод).',
  },
  en: {
    indicator: 'Indicator',
    period: 'Period',
    previous: 'Previous period',
    change: 'Change',
    pnl: 'Profit and loss',
    cashflow: 'Cash flow',
    received: 'Received from parents',
    ofWhich: 'of which',
    refunded: 'Refunds',
    revenue: 'Revenue net of refunds',
    operating: 'Operating expenses',
    operatingProfit: 'Operating profit',
    capital: 'Capital investments',
    inflow: 'Money in',
    outflowOperating: 'Money out: operating expenses',
    outflowCapital: 'Money out: capital investments',
    netCashFlow: 'Net cash flow',
    category: 'Category',
    kind: 'Expense type',
    amount: 'Amount',
    share: 'Share, %',
    entries: 'Entries',
    month: 'Month',
    income: 'Income',
    profit: 'Operating profit',
    basis: 'Money is counted on the day it moved (cash basis).',
  },
} as const

type Cell = string | number
const text = (value: string): string => safeText(value)

function totalsSheet(summary: FinanceSummary, lang: ExportLang): Cell[][] {
  const L = LABELS[lang]
  const c = summary.current
  const p = summary.previous
  const header: Cell[] = [
    L.indicator,
    `${formatDay(c.from)} – ${formatDay(c.to)}`,
    `${formatDay(p.from)} – ${formatDay(p.to)}`,
    L.change,
  ]
  const row = (label: string, now: number, before: number): Cell[] => [
    label,
    now,
    before,
    Math.round((now - before) * 100) / 100,
  ]
  return [
    [text(L.basis)],
    [],
    [L.pnl],
    header,
    row(L.received, c.income.received, p.income.received),
    ...(['cash', 'bank_transfer', 'card', 'finik', 'other'] as const)
      .filter((m) => c.income.byMethod[m] !== 0 || p.income.byMethod[m] !== 0)
      .map((m) =>
        row(
          `  ${L.ofWhich}: ${PAYMENT_METHOD_LABELS[lang][m]}`,
          c.income.byMethod[m],
          p.income.byMethod[m]
        )
      ),
    row(L.refunded, -c.income.refunded, -p.income.refunded),
    row(L.revenue, c.income.net, p.income.net),
    row(L.operating, -c.expenses.operating, -p.expenses.operating),
    row(L.operatingProfit, c.operatingProfit, p.operatingProfit),
    row(`${L.capital} *`, -c.expenses.capital, -p.expenses.capital),
    [],
    [L.cashflow],
    header,
    row(L.inflow, c.income.net, p.income.net),
    row(L.outflowOperating, -c.expenses.operating, -p.expenses.operating),
    row(L.outflowCapital, -c.expenses.capital, -p.expenses.capital),
    row(L.netCashFlow, c.netCashFlow, p.netCashFlow),
  ]
}

// ── the journal of payments: who paid, when, how much, how ──────────────────

export interface JournalRow {
  kind: 'payment' | 'refund'
  date: string
  /** a refund is negative: it is money that went back */
  amount: number
  method: PaymentMethod | null
  note: string
  childName: string
  branchName: string
  authorName: string
}

const JOURNAL_COLUMNS: Record<ExportLang, string[]> = {
  ru: [
    'Дата',
    'Тип',
    'Ребёнок',
    'Сумма',
    'Валюта',
    'Способ оплаты',
    'Заметка',
    'Кто внёс запись',
    'Филиал',
  ],
  en: [
    'Date',
    'Type',
    'Child',
    'Amount',
    'Currency',
    'Payment method',
    'Note',
    'Entered by',
    'Branch',
  ],
}

const PAYMENT_METHOD_LABELS: Record<ExportLang, Record<PaymentMethod, string>> = {
  ru: {
    cash: 'Наличные',
    bank_transfer: 'Перевод',
    card: 'Карта',
    finik: 'Finik',
    other: 'Другое',
  },
  en: { cash: 'Cash', bank_transfer: 'Transfer', card: 'Card', finik: 'Finik', other: 'Other' },
}

const JOURNAL_KIND: Record<ExportLang, Record<JournalRow['kind'], string>> = {
  ru: { payment: 'Оплата', refund: 'Возврат' },
  en: { payment: 'Payment', refund: 'Refund' },
}

/** The payments and refunds of a period as rows, oldest first, with names instead of ids. */
export function journalRows(
  received: IncomeEvent[],
  refunds: RefundEvent[],
  names: {
    child: (id: string) => string
    branch: (id: string | null) => string
    author: (uid: string | null) => string
  }
): JournalRow[] {
  const rows: JournalRow[] = [
    ...received.map((e) => ({
      kind: 'payment' as const,
      date: e.date,
      amount: e.amount,
      method: e.method,
      note: e.note ?? '',
      childName: names.child(e.childId),
      branchName: names.branch(e.branchId),
      authorName: names.author(e.recordedBy),
    })),
    ...refunds.map((r) => ({
      kind: 'refund' as const,
      date: r.date,
      amount: -r.amount,
      method: null,
      note: '',
      childName: names.child(r.childId),
      branchName: names.branch(r.branchId),
      authorName: '',
    })),
  ]
  return rows.sort(
    (a, b) => a.date.localeCompare(b.date) || a.childName.localeCompare(b.childName, 'ru')
  )
}

function journalCells(row: JournalRow, lang: ExportLang): Array<string | number> {
  return [
    formatDay(row.date),
    JOURNAL_KIND[lang][row.kind],
    row.childName,
    row.amount,
    'KGS',
    row.method ? PAYMENT_METHOD_LABELS[lang][row.method] : '',
    row.note,
    row.authorName,
    row.branchName,
  ]
}

export function buildJournalCsv(rows: JournalRow[], lang: ExportLang): string {
  const line = (cells: Array<string | number>) =>
    cells
      .map((c) => (typeof c === 'number' ? formatAmount(c, lang) : csvCell(c, DELIMITER)))
      .join(DELIMITER)
  return (
    BOM +
    [line(JOURNAL_COLUMNS[lang]), ...rows.map((r) => line(journalCells(r, lang)))].join(EOL) +
    EOL
  )
}

/** The workbook, as the bytes of an .xlsx file. */
export function buildReportWorkbook(
  rows: ExpenseExportRow[],
  summary: FinanceSummary,
  lang: ExportLang,
  journal: JournalRow[] = []
): Buffer {
  const L = LABELS[lang]
  const S = SHEETS[lang]
  const workbook = utils.book_new()
  const add = (name: string, data: Cell[][], widths: number[]) => {
    const sheet = utils.aoa_to_sheet(data)
    sheet['!cols'] = widths.map((wch) => ({ wch }))
    utils.book_append_sheet(workbook, sheet, name)
  }

  add(
    S.expenses,
    [
      COLUMNS[lang],
      ...rows.map((r) => detailCells(r, lang).map((v) => (typeof v === 'string' ? text(v) : v))),
    ],
    [12, 28, 14, 14, 8, 20, 28, 36, 20, 12, 22]
  )
  add(
    S.categories,
    [
      [L.category, L.kind, L.amount, L.share, L.entries],
      ...summary.byCategory.map((c) => [
        text(c.name),
        KINDS[lang][c.kind],
        c.amount,
        c.share,
        c.count,
      ]),
    ],
    [32, 16, 14, 10, 10]
  )
  add(
    S.months,
    [
      [L.month, L.income, L.operating, L.capital, L.profit, L.netCashFlow],
      ...summary.byMonth.map((m) => [
        m.month,
        m.income,
        m.operating,
        m.capital,
        m.operatingProfit,
        m.netCashFlow,
      ]),
    ],
    [10, 14, 14, 14, 18, 18]
  )
  add(S.totals, totalsSheet(summary, lang), [44, 26, 26, 16])
  add(
    S.payments,
    [
      JOURNAL_COLUMNS[lang],
      ...journal.map((r) =>
        journalCells(r, lang).map((v) => (typeof v === 'string' ? text(v) : v))
      ),
    ],
    [12, 10, 28, 14, 8, 18, 30, 22, 20]
  )

  return write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}
