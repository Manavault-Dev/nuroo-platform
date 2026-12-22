/**
 * The simple way to keep the books of a center: each child has a plan (an amount and a day),
 * the system makes the monthly charges by itself, and a person records what was paid.
 * No one writes an invoice. Under the hood a charge is an invoice with an id fixed by child
 * and month, so the payments, reports and Finik all keep working on the same records.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { docToInvoice, type InvoiceDoc } from '../invoice.service.js'
import { recordInvoiceEvent } from '../invoiceEvents.js'
import {
  afterVoid,
  paidAmountOf,
  remainingOf,
  MANUALLY_PAYABLE_SOURCES,
  type ManualPaymentMethod,
} from '../invoicePayments.js'
import { recordManualPayment, dayToDate } from '../invoicePayments.service.js'
import {
  buildBoard,
  monthOfInvoice,
  type BoardChild,
  type BoardRow,
  type BoardTotals,
} from './paymentBoard.js'
import { todayInOrgTime } from '../invoiceReport.js'
import { coversMonth, docToVacation, type Vacation } from './vacation.js'
import { chargeDueDate, chargeId, chargeMonths, docToPlan, monthRange } from './feePlan.js'

const INVOICES = (orgId: string) => `organizations/${orgId}/invoices`
const CHILDREN = (orgId: string) => `organizations/${orgId}/children`
const round2 = (n: number) => Math.round(n * 100) / 100

const MONTH_NAMES = [
  'январь',
  'февраль',
  'март',
  'апрель',
  'май',
  'июнь',
  'июль',
  'август',
  'сентябрь',
  'октябрь',
  'ноябрь',
  'декабрь',
]
const monthTitle = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return `${MONTH_NAMES[m - 1]} ${y}`
}

export interface BoardData {
  month: string
  rows: BoardRow[]
  totals: BoardTotals
}

/** The children of the organization with their plans, for one branch or all. */
async function loadChildren(
  db: Firestore,
  orgId: string,
  branch: string | null
): Promise<BoardChild[]> {
  const snap = await db.collection(CHILDREN(orgId)).where('assigned', '==', true).get()
  return snap.docs
    .filter((d) => (branch ? (d.data().branchId ?? null) === branch : true))
    .map((d) => toBoardChild(d.id, d.data()))
}

function toBoardChild(id: string, data: Record<string, unknown>): BoardChild & { from?: string } {
  const plan = docToPlan(data)
  return {
    id,
    name: String(data.name ?? data.childName ?? ''),
    // the child's parent is `parentUserId`; `parentId` is only on very old records
    parentId: ((data.parentUserId ?? data.parentId) as string | null | undefined) ?? null,
    branchId: (data.branchId as string | null | undefined) ?? null,
    // the month it starts is kept too: the screens show and change it
    plan: plan ? { amount: plan.amount, dueDay: plan.dueDay, from: plan.from } : null,
    vacation: docToVacation(data),
    // kept for charging: where the plan starts
    ...(plan ? { from: plan.from } : {}),
  } as BoardChild & { from?: string }
}

/**
 * Everything the board needs: what is owed (any age) and what belongs to the months from the
 * earliest plan up to now and the month on screen, merged without repeats.
 */
async function loadInvoices(
  db: Firestore,
  orgId: string,
  fromMonth: string,
  toMonth: string,
  screenMonth: string
): Promise<InvoiceDoc[]> {
  const base = db.collection(INVOICES(orgId))
  const range = (a: string, b: string) => ({ from: monthRange(a).first, to: monthRange(b).last })
  const wide = range(
    fromMonth < screenMonth ? fromMonth : screenMonth,
    toMonth > screenMonth ? toMonth : screenMonth
  )
  const screen = range(screenMonth, screenMonth)

  const [owing, byPeriod, byDue] = await Promise.all([
    base.where('status', 'in', ['pending', 'upcoming', 'overdue']).limit(5000).get(),
    base
      .where('periodStart', '>=', wide.from)
      .where('periodStart', '<=', wide.to)
      .limit(5000)
      .get(),
    // invoices made by hand have no billing period: they belong to the month they fall due
    base.where('dueDate', '>=', screen.from).where('dueDate', '<=', screen.to).limit(5000).get(),
  ])
  const byId = new Map<string, InvoiceDoc>()
  for (const doc of [...owing.docs, ...byPeriod.docs, ...byDue.docs])
    byId.set(doc.id, docToInvoice(doc))
  return [...byId.values()]
}

/**
 * Make the charges the plans call for and nobody has made yet: one per child per month, from the
 * month the plan began up to now. An invoice that exists for the month in any state — even one
 * a person canceled — is respected: the system does not bring it back.
 */
async function ensureCharges(
  db: Firestore,
  orgId: string,
  children: Array<BoardChild & { from?: string }>,
  invoices: InvoiceDoc[],
  currentMonth: string
): Promise<InvoiceDoc[]> {
  const have = new Set(
    invoices
      .filter((i) => i.sourceType === 'monthly_tuition')
      .map((i) => `${i.childId}|${monthOfInvoice(i)}`)
  )
  const made: InvoiceDoc[] = []

  for (const child of children) {
    if (!child.plan || !child.from) continue
    for (const month of chargeMonths({ ...child.plan, from: child.from }, currentMonth)) {
      if (have.has(`${child.id}|${month}`)) continue
      // a month entirely on vacation is not charged
      if (coversMonth(child.vacation, month)) continue
      const id = chargeId(child.id, month)
      const ref = db.doc(`${INVOICES(orgId)}/${id}`)
      const { first, last } = monthRange(month)
      const now = new Date()
      const data = {
        orgId,
        parentId: child.parentId ?? '',
        childId: child.id,
        childName: child.name,
        amount: child.plan.amount,
        currency: 'KGS',
        description: `Оплата за ${monthTitle(month)}`,
        dueDate: chargeDueDate(month, child.plan.dueDay),
        status: 'pending',
        branchId: child.branchId,
        sourceType: 'monthly_tuition',
        periodStart: first,
        periodEnd: last,
        paidAmount: 0,
        createdBy: 'system',
        createdAt: now,
        updatedAt: now,
      }
      let created = false
      await db.runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists) return
        tx.set(ref, data)
        created = true
      })
      if (created) {
        made.push({
          ...(data as unknown as InvoiceDoc),
          id,
          invoiceId: id,
          refunds: [],
          ledger: false,
        })
        await recordInvoiceEvent(db, orgId, id, {
          type: 'created',
          cause: 'monthly_generation',
          actorRole: 'system',
          to: 'pending',
          amount: child.plan.amount,
          sourceType: 'monthly_tuition',
        })
      }
    }
  }
  return made
}

/** The board for a month. Opening it also makes any charge the plans owe, so nothing has to be pressed. */
export async function loadBoard(
  db: Firestore,
  orgId: string,
  month: string,
  today: string,
  branch: string | null
): Promise<BoardData> {
  const currentMonth = today.slice(0, 7)
  await adoptLegacyPlans(db, orgId)
  const children = (await loadChildren(db, orgId, branch)) as Array<BoardChild & { from?: string }>
  const froms = children.map((c) => c.from).filter((f): f is string => !!f)
  const earliest = froms.length > 0 ? froms.reduce((a, b) => (a < b ? a : b)) : currentMonth

  let invoices = await loadInvoices(db, orgId, earliest, currentMonth, month)
  await healChargeParents(db, orgId, children, invoices)
  const made = await ensureCharges(db, orgId, children, invoices, currentMonth)
  invoices = [...invoices, ...made]
  const archived = await loadArchivedDebtors(db, orgId, branch, children, invoices)

  const { rows, totals } = buildBoard({
    children: [...children, ...archived],
    invoices,
    month,
    today,
  })
  return { month, rows, totals }
}

/**
 * Plan charges made before the board knew the child's parent have none, so the parent never saw
 * them and no reminder reached them. Give them the child's parent. Safe to repeat.
 */
async function healChargeParents(
  db: Firestore,
  orgId: string,
  children: BoardChild[],
  invoices: InvoiceDoc[]
): Promise<void> {
  const parentOf = new Map(children.map((c) => [c.id, c.parentId]))
  for (const invoice of invoices) {
    const parent = parentOf.get(invoice.childId ?? '')
    if (!invoice.id.startsWith('fee_') || invoice.parentId || !parent) continue
    await db.doc(`${INVOICES(orgId)}/${invoice.id}`).set({ parentId: parent }, { merge: true })
    invoice.parentId = parent
  }
}

/**
 * Children in the archive who still owe: they stay on the board, marked, until it is settled.
 * They have no plan here, so nothing new is charged to them.
 */
async function loadArchivedDebtors(
  db: Firestore,
  orgId: string,
  branch: string | null,
  children: BoardChild[],
  invoices: InvoiceDoc[]
): Promise<BoardChild[]> {
  const onBoard = new Set(children.map((c) => c.id))
  const owing = [
    ...new Set(
      invoices
        .filter(
          (i) =>
            i.childId &&
            !onBoard.has(i.childId) &&
            ['pending', 'upcoming', 'overdue'].includes(i.status) &&
            remainingOf(i) > 0
        )
        .map((i) => i.childId as string)
    ),
  ]
  if (owing.length === 0) return []
  const snaps = await db.getAll(...owing.map((id) => db.doc(`${CHILDREN(orgId)}/${id}`)))
  const out: BoardChild[] = []
  for (const snap of snaps) {
    const data = snap.data()
    if (!snap.exists || !data || data.assigned !== false) continue
    if (branch && (data.branchId ?? null) !== branch) continue
    const archived = data.archived as { leftOn?: string; parentUserId?: string } | undefined
    out.push({
      id: snap.id,
      name: String(data.name ?? data.childName ?? ''),
      parentId: data.parentUserId ?? archived?.parentUserId ?? data.previousParentUserId ?? null,
      branchId: (data.branchId as string | null | undefined) ?? null,
      plan: null,
      vacation: null,
      archived: { leftOn: archived?.leftOn ?? null },
    })
  }
  return out
}

/**
 * A center that used the old per-child plans keeps them: each active one becomes the child's
 * plan (same amount and day, starting at the month its next invoice was due) and the old plan
 * is closed, so nothing is charged twice and nobody has to enter it again. Safe to repeat.
 */
export async function adoptLegacyPlans(db: Firestore, orgId: string): Promise<number> {
  const old = await db
    .collection(`organizations/${orgId}/childBillingProfiles`)
    .where('status', '==', 'active')
    .get()
  let adopted = 0
  for (const profile of old.docs) {
    const data = profile.data()
    const childRef = db.doc(`${CHILDREN(orgId)}/${data.childId}`)
    const child = await childRef.get()
    if (!child.exists) continue
    const now = new Date()
    if (!docToPlan(child.data() ?? {})) {
      const next = data.nextInvoiceDate?.toDate?.() as Date | undefined
      await childRef.set(
        {
          fee: {
            amount: Number(data.amount),
            dueDay: Math.min(31, Math.max(1, Number(data.dueDayOfMonth) || 1)),
            from: todayInOrgTime(next ?? now).slice(0, 7),
            updatedBy: 'migration',
            updatedAt: now,
          },
          updatedAt: now,
        },
        { merge: true }
      )
      adopted += 1
    }
    await profile.ref.set(
      { status: 'canceled', adoptedAsFee: true, updatedAt: now },
      { merge: true }
    )
  }
  return adopted
}

/**
 * Give every child who has no plan the same one: the quick way to set up a whole center. A child
 * who already has a plan is left as it is. Returns how many were given the plan.
 */
export async function setFeePlanForAll(
  db: Firestore,
  orgId: string,
  plan: { amount: number; dueDay: number; from: string },
  branch: string | null,
  actorUid: string
): Promise<number> {
  const children = await loadChildren(db, orgId, branch)
  let count = 0
  for (const child of children) {
    if (child.plan) continue
    if ((await setFeePlan(db, orgId, child.id, plan, actorUid)) === 'ok') count += 1
  }
  return count
}

// ── vacation ────────────────────────────────────────────────────────────────

export type VacationResult =
  | { ok: true; zeroed: number; kept: number }
  | { ok: false; code: 'NOT_FOUND' }

/**
 * Put a child on vacation (or change it). Months it covers entirely are not charged: those not
 * made yet are skipped, and a charge already made with nothing paid on it is brought to nothing.
 * One that already has money on it, or a Finik link, is left for a person to decide; `kept` says
 * how many. Taking the vacation away later does not bring back what was set to nothing.
 */
export async function setVacation(
  db: Firestore,
  orgId: string,
  childId: string,
  vacation: Vacation,
  actorUid: string,
  today: string
): Promise<VacationResult> {
  const ref = db.doc(`${CHILDREN(orgId)}/${childId}`)
  if (!(await ref.get()).exists) return { ok: false, code: 'NOT_FOUND' }
  const now = new Date()
  await ref.set(
    { vacation: { ...vacation, setBy: actorUid, setAt: now }, updatedAt: now },
    { merge: true }
  )

  let zeroed = 0
  let kept = 0
  const current = today.slice(0, 7)
  let [y, m] = vacation.from.slice(0, 7).split('-').map(Number)
  const [cy, cm] = current.split('-').map(Number)
  // only months that can already have a charge: up to this one
  for (let guard = 0; guard < 120 && (y < cy || (y === cy && m <= cm)); guard += 1) {
    const month = `${y}-${String(m).padStart(2, '0')}`
    if (coversMonth(vacation, month)) {
      const id = chargeId(childId, month)
      const snap = await db.doc(`${INVOICES(orgId)}/${id}`).get()
      if (snap.exists) {
        const invoice = docToInvoice(snap)
        const untouched =
          !['canceled', 'expired', 'failed'].includes(invoice.status) &&
          invoice.amount > 0 &&
          paidAmountOf(invoice) === 0
        if (untouched) {
          const result = await adjustChargeAmount(db, orgId, id, 0, 'vacation', actorUid, today)
          if (result.ok) zeroed += 1
          else kept += 1
        } else if (
          !['canceled', 'expired', 'failed'].includes(invoice.status) &&
          invoice.amount > 0
        ) {
          kept += 1
        }
      }
    }
    if (m === 12) {
      y += 1
      m = 1
    } else m += 1
  }
  return { ok: true, zeroed, kept }
}

/** The child is back for good: no vacation any more. */
export async function clearVacation(
  db: Firestore,
  orgId: string,
  childId: string
): Promise<boolean> {
  const ref = db.doc(`${CHILDREN(orgId)}/${childId}`)
  if (!(await ref.get()).exists) return false
  await ref.set({ vacation: null, updatedAt: new Date() }, { merge: true })
  return true
}

// ── a charge outside the plan ───────────────────────────────────────────────

export type ExtraChargeResult =
  | { ok: true; invoiceId: string; duplicate: boolean }
  | { ok: false; code: 'NOT_FOUND' }

/**
 * Something the child owes besides the usual month: a trip, a uniform. One amount, a few words
 * to say what for, a day it is due. It lands on the same board and is paid like any month. The
 * id comes from the request, so a second click on the same form adds nothing.
 */
export async function addExtraCharge(
  db: Firestore,
  orgId: string,
  childId: string,
  input: {
    requestId: string
    amount: number
    description: string
    kind?: 'entry_fee'
    dueDate: string
  },
  actorUid: string
): Promise<ExtraChargeResult> {
  const childSnap = await db.doc(`${CHILDREN(orgId)}/${childId}`).get()
  if (!childSnap.exists) return { ok: false, code: 'NOT_FOUND' }
  const child = childSnap.data() ?? {}
  const id = `extra_${input.requestId}`
  const ref = db.doc(`${INVOICES(orgId)}/${id}`)
  const now = new Date()
  let duplicate = false

  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) {
      duplicate = true
      return
    }
    tx.set(ref, {
      orgId,
      parentId: (child.parentId as string | null | undefined) ?? '',
      childId,
      childName: String(child.name ?? child.childName ?? ''),
      amount: input.amount,
      currency: 'KGS',
      description: input.description,
      dueDate: input.dueDate,
      status: 'pending',
      branchId: (child.branchId as string | null | undefined) ?? null,
      sourceType: 'manual',
      sourceId: null,
      chargeKind: input.kind ?? null,
      paidAmount: 0,
      createdBy: actorUid,
      createdAt: now,
      updatedAt: now,
    })
  })
  if (!duplicate) {
    await recordInvoiceEvent(db, orgId, id, {
      type: 'created',
      cause: 'manual',
      actorRole: 'staff',
      actorId: actorUid,
      to: 'pending',
      amount: input.amount,
      sourceType: 'manual',
    })
  }
  return { ok: true, invoiceId: id, duplicate }
}

// ── taking a payment for a child ────────────────────────────────────────────

export type AcceptResult =
  | {
      ok: true
      applied: Array<{ invoiceId: string; amount: number }>
      /** how much of the money was applied (less than asked if someone else paid in the meantime) */
      received: number
      /** what the child still owes up to that month after this payment */
      debtLeft: number
      /** who to tell: the parent linked to the child, when there is one */
      parentId: string
      childName: string
    }
  | { ok: false; code: 'NOTHING_OWED' | 'EXCEEDS_DEBT'; debt: number }

/**
 * Money from a child's family: it pays off the oldest debt first and then the next, up to what
 * is owed. More than is owed is refused rather than kept as credit.
 */
export async function acceptChildPayment(
  db: Firestore,
  orgId: string,
  childId: string,
  input: {
    upToMonth: string
    amount: number
    method: ManualPaymentMethod
    date: string
    note: string | null
  },
  actorUid: string
): Promise<AcceptResult> {
  const snap = await db.collection(INVOICES(orgId)).where('childId', '==', childId).get()
  const owing = snap.docs
    .map((d) => docToInvoice(d))
    .filter(
      (i) =>
        ['pending', 'upcoming', 'overdue'].includes(i.status) &&
        (MANUALLY_PAYABLE_SOURCES as readonly string[]).includes(i.sourceType) &&
        monthOfInvoice(i) <= input.upToMonth &&
        i.amount - paidAmountOf(i) > 0
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id))

  const debt = round2(owing.reduce((s, i) => s + (i.amount - paidAmountOf(i)), 0))
  if (debt <= 0) return { ok: false, code: 'NOTHING_OWED', debt }
  if (round2(input.amount) > debt) return { ok: false, code: 'EXCEEDS_DEBT', debt }

  const applied: Array<{ invoiceId: string; amount: number }> = []
  let left = round2(input.amount)
  for (const invoice of owing) {
    if (left <= 0) break
    const part = Math.min(left, round2(invoice.amount - paidAmountOf(invoice)))
    const result = await recordManualPayment(
      db,
      orgId,
      invoice.id,
      { amount: part, method: input.method, date: input.date, note: input.note },
      actorUid
    )
    // Someone else paid in the meantime: stop here and say what was applied.
    if (result.ok === false) break
    applied.push({ invoiceId: invoice.id, amount: part })
    left = round2(left - part)
  }
  const paid = round2(applied.reduce((sum, a) => sum + a.amount, 0))
  const first = owing[0]
  return {
    ok: true,
    applied,
    received: paid,
    debtLeft: round2(debt - paid),
    parentId: owing.find((i) => i.parentId)?.parentId ?? '',
    childName: (first.childName ?? '').trim(),
  }
}

// ── months that were paid before the system was used ────────────────────────

export type PastSkipReason =
  | 'ALREADY_PAID'
  | 'NO_CHARGE'
  | 'OUT_OF_RANGE'
  /** a month written in by hand that already has a charge: tick that charge instead */
  | 'HAS_CHARGE'

export type PastPaymentResult =
  | {
      ok: true
      /** months that were marked paid, with what was recorded */
      paid: Array<{ month: string; amount: number; date: string }>
      /** months left as they were, and why */
      skipped: Array<{ month: string; reason: PastSkipReason }>
    }
  | { ok: false; code: 'NOT_FOUND' | 'NO_PLAN' }

/** The earliest month a past payment may be written in for. */
const EARLIEST_PAST_MONTH = '2015-01'

/**
 * Put into the books what was paid before the center used the system (what its spreadsheet kept),
 * in two ways that can be mixed:
 *  - `months`: tick charges the plan already made (each paid in full);
 *  - `entries`: write in a month with its amount, even one before the plan or the child had any
 *    charge. The month's charge is made already paid.
 * Every month is dated the day it fell due (never in the future), so the income lands in the month
 * it belongs to. It goes to exactly the months given, not to the oldest debt, and it tells the
 * parent nothing: an old payment is not news.
 */
export async function recordPastPayments(
  db: Firestore,
  orgId: string,
  childId: string,
  input: {
    months: string[]
    entries: Array<{ month: string; amount: number }>
    method: ManualPaymentMethod
  },
  actorUid: string,
  today: string
): Promise<PastPaymentResult> {
  const snap = await db.doc(`${CHILDREN(orgId)}/${childId}`).get()
  if (!snap.exists) return { ok: false, code: 'NOT_FOUND' }
  const child = toBoardChild(snap.id, snap.data() ?? {})
  const hasPlan = !!child.plan && !!child.from
  if (input.months.length > 0 && input.entries.length === 0 && !hasPlan) {
    return { ok: false, code: 'NO_PLAN' }
  }

  const currentMonth = today.slice(0, 7)
  const owned = await db.collection(INVOICES(orgId)).where('childId', '==', childId).get()
  let invoices = owned.docs.map((d) => docToInvoice(d))
  // the plan may have just been set earlier: make the charges it calls for before marking them
  if (hasPlan) {
    invoices = [...invoices, ...(await ensureCharges(db, orgId, [child], invoices, currentMonth))]
  }
  const live = (i: InvoiceDoc) => !['canceled', 'expired', 'failed'].includes(i.status)
  const invoiceOfMonth = (month: string) =>
    invoices.find(
      (i) => i.sourceType === 'monthly_tuition' && monthOfInvoice(i) === month && live(i)
    )

  const paid: Array<{ month: string; amount: number; date: string }> = []
  const skipped: Array<{ month: string; reason: PastSkipReason }> = []

  const payInFull = async (invoice: InvoiceDoc, month: string): Promise<boolean> => {
    const left = round2(invoice.amount - paidAmountOf(invoice))
    if (left <= 0) {
      skipped.push({ month, reason: 'ALREADY_PAID' })
      return false
    }
    const date = invoice.dueDate < today ? invoice.dueDate : today
    const result = await recordManualPayment(
      db,
      orgId,
      invoice.id,
      { amount: left, method: input.method, date, note: null },
      actorUid
    )
    if (result.ok === false) {
      // paid by someone else a moment ago: nothing to do for this month
      skipped.push({ month, reason: 'ALREADY_PAID' })
      return false
    }
    paid.push({ month, amount: left, date })
    return true
  }

  // 1. charges that already exist, ticked
  for (const month of [...new Set(input.months)].sort()) {
    if (!hasPlan || month < (child.from as string) || month > currentMonth) {
      skipped.push({ month, reason: 'OUT_OF_RANGE' })
      continue
    }
    const invoice = invoiceOfMonth(month)
    if (!invoice) {
      skipped.push({ month, reason: 'NO_CHARGE' })
      continue
    }
    await payInFull(invoice, month)
  }

  // 2. months written in by hand
  const dueDay = child.plan?.dueDay ?? 10
  const seen = new Set<string>()
  for (const entry of [...input.entries].sort((a, b) => a.month.localeCompare(b.month))) {
    const { month } = entry
    if (seen.has(month)) continue
    seen.add(month)
    // only past months: the month still going is paid the usual way
    if (month < EARLIEST_PAST_MONTH || month >= currentMonth) {
      skipped.push({ month, reason: 'OUT_OF_RANGE' })
      continue
    }
    const existing = invoiceOfMonth(month)
    if (existing) {
      skipped.push({
        month,
        reason:
          round2(existing.amount - paidAmountOf(existing)) > 0 ? 'HAS_CHARGE' : 'ALREADY_PAID',
      })
      continue
    }

    const id = chargeId(childId, month)
    const ref = db.doc(`${INVOICES(orgId)}/${id}`)
    const { first, last } = monthRange(month)
    const dueDate = chargeDueDate(month, dueDay)
    const now = new Date()
    const data = {
      orgId,
      parentId: child.parentId ?? '',
      childId,
      childName: child.name,
      amount: entry.amount,
      currency: 'KGS',
      description: `Оплата за ${monthTitle(month)}`,
      dueDate,
      status: 'pending',
      branchId: child.branchId,
      sourceType: 'monthly_tuition',
      periodStart: first,
      periodEnd: last,
      paidAmount: 0,
      createdBy: actorUid,
      createdAt: now,
      updatedAt: now,
    }
    let created = false
    await db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) return
      tx.set(ref, data)
      created = true
    })
    if (!created) {
      // the same month written at the same moment from another window
      skipped.push({ month, reason: 'ALREADY_PAID' })
      continue
    }
    await recordInvoiceEvent(db, orgId, id, {
      type: 'created',
      cause: 'historical_entry',
      actorRole: 'staff',
      to: 'pending',
      amount: entry.amount,
      sourceType: 'monthly_tuition',
    })
    const made = {
      ...(data as unknown as InvoiceDoc),
      id,
      invoiceId: id,
      refunds: [],
      ledger: false,
    }
    if (await payInFull(made, month)) {
      invoices.push(made)
    } else {
      // could not be paid: do not leave a debt that nobody asked for
      await ref.delete()
    }
  }
  return { ok: true, paid, skipped }
}

// ── changing one month ──────────────────────────────────────────────────────

export type AdjustResult =
  | { ok: true; invoice: InvoiceDoc }
  | {
      ok: false
      code: 'NOT_FOUND' | 'NOT_ADJUSTABLE' | 'HAS_FINIK_LINK' | 'BELOW_PAID'
      paid?: number
    }

/**
 * Change what a month asks of a child (a discount, days off): 0 means this month is not charged.
 * It cannot go below what was already paid, and an invoice with a live Finik link keeps its
 * amount, since the parent's payment page shows it.
 */
export async function adjustChargeAmount(
  db: Firestore,
  orgId: string,
  invoiceId: string,
  amount: number,
  note: string | null,
  actorUid: string,
  today: string
): Promise<AdjustResult> {
  const ref = db.doc(`${INVOICES(orgId)}/${invoiceId}`)
  let outcome = { ok: false, code: 'NOT_FOUND' } as AdjustResult
  let before = 0

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) return
    const invoice = docToInvoice(snap)
    if (
      invoice.orgId !== orgId ||
      !(MANUALLY_PAYABLE_SOURCES as readonly string[]).includes(invoice.sourceType) ||
      ['canceled', 'expired', 'failed'].includes(invoice.status)
    ) {
      outcome = { ok: false, code: 'NOT_ADJUSTABLE' }
      return
    }
    if (invoice.providerPaymentId && invoice.status !== 'paid') {
      outcome = { ok: false, code: 'HAS_FINIK_LINK' }
      return
    }
    const paid = paidAmountOf(invoice)
    const next = round2(amount)
    if (next < paid) {
      outcome = { ok: false, code: 'BELOW_PAID', paid }
      return
    }

    const now = new Date()
    const fullyPaid = next <= paid
    const patch: Record<string, unknown> = { amount: next, updatedAt: now }
    if (fullyPaid) {
      patch.status = 'paid'
      patch.paidAmount = paid
      if (invoice.status !== 'paid') patch.paidAt = dayToDate(today)
    } else if (invoice.status === 'paid') {
      // it asks for more than was paid now: owing again
      const reopened = afterVoid({ ...invoice, amount: next }, 0, today)
      patch.status = reopened.status
      patch.paidAt = null
    }
    tx.set(ref, patch, { merge: true })
    before = invoice.amount
    outcome = {
      ok: true,
      invoice: { ...invoice, amount: next, ...(patch as Partial<InvoiceDoc>) },
    }
  })

  if (outcome.ok) {
    await recordInvoiceEvent(db, orgId, invoiceId, {
      type: 'status_changed',
      cause: 'staff_payment',
      actorRole: 'staff',
      actorId: actorUid,
      from: String(before),
      to: String(outcome.invoice.amount),
      amount: outcome.invoice.amount,
      note: note ? `amount changed: ${note}` : 'amount changed',
    })
  }
  return outcome
}

// ── the plan itself ─────────────────────────────────────────────────────────

/**
 * Set a child's plan. If the child still has an old Finik billing plan, that one is stopped so
 * the two never both charge the same month.
 */
export async function setFeePlan(
  db: Firestore,
  orgId: string,
  childId: string,
  plan: { amount: number; dueDay: number; from: string },
  actorUid: string
): Promise<'ok' | 'NOT_FOUND'> {
  const ref = db.doc(`${CHILDREN(orgId)}/${childId}`)
  if (!(await ref.get()).exists) return 'NOT_FOUND'
  const now = new Date()
  await ref.set(
    { fee: { ...plan, updatedBy: actorUid, updatedAt: now }, updatedAt: now },
    { merge: true }
  )

  const legacy = await db
    .collection(`organizations/${orgId}/childBillingProfiles`)
    .where('childId', '==', childId)
    .where('status', 'in', ['active', 'paused'])
    .get()
  for (const doc of legacy.docs) {
    await doc.ref.set({ status: 'canceled', updatedAt: now }, { merge: true })
  }
  return 'ok'
}

/** Stop charging a child: what was already charged stays. */
export async function clearFeePlan(
  db: Firestore,
  orgId: string,
  childId: string
): Promise<boolean> {
  const ref = db.doc(`${CHILDREN(orgId)}/${childId}`)
  if (!(await ref.get()).exists) return false
  await ref.set({ fee: null, updatedAt: new Date() }, { merge: true })
  return true
}
