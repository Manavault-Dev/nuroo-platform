/**
 * What an invoice is for, and the history of what happened to it.
 *
 * The real invoice service over an in-memory Firestore (dates become timestamps, as in the
 * real one). The history must say who did what, and must never get in the way of the
 * payment it describes.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { resolveSourceType } from '../invoiceSource.js'

vi.mock('../../../config/index.js', () => ({ config: { BACKEND_PUBLIC_URL: 'http://api.test' } }))
vi.mock('firebase-admin', () => ({
  default: {
    firestore: { FieldValue: { serverTimestamp: () => new Date('2026-12-01T10:00:00Z') } },
  },
}))
vi.mock('../../../modules/notifications/notification.service.js', () => ({
  dispatch: vi.fn().mockResolvedValue(undefined),
}))
const provider = {
  createInvoice: vi.fn().mockResolvedValue({
    providerPaymentId: 'pp1',
    paymentUrl: 'https://pay/1',
    status: 'pending',
  }),
  cancelInvoice: vi.fn().mockResolvedValue(undefined),
}
vi.mock('../providers/registry.js', () => ({ getOrgPaymentProvider: async () => provider }))

// ── in-memory Firestore ─────────────────────────────────────────────────────

type Data = Record<string, unknown>
const store = new Map<string, Data>()
let counter = 0
let failEventWrites = false

const stored = (d: Data): Data =>
  Object.fromEntries(
    Object.entries(d).map(([k, v]) => [k, v instanceof Date ? { toDate: () => v } : v])
  )
const time = (v: unknown) => ((v as { toDate?: () => Date })?.toDate?.() ?? (v as Date)).getTime()

function docRef(path: string) {
  return {
    id: path.split('/').pop()!,
    path,
    get: async () => ({
      exists: store.has(path),
      id: path.split('/').pop(),
      data: () => store.get(path),
    }),
    set: async (d: Data) => void store.set(path, stored(d)),
    update: async (d: Data) => {
      if (!store.has(path)) throw new Error(`NOT_FOUND ${path}`)
      store.set(path, { ...store.get(path)!, ...stored(d) })
    },
  }
}
function collectionRef(path: string) {
  const filters: Array<[string, unknown]> = []
  let order: string | null = null
  const query = {
    where: (f: string, _op: string, v: unknown) => (filters.push([f, v]), query),
    orderBy: (f: string) => ((order = f), query),
    limit: () => query,
    get: async () => {
      const prefix = `${path}/`
      let rows = [...store.entries()]
        .filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
        .filter(([, d]) => filters.every(([f, v]) => d[f] === v))
      if (order) rows = rows.sort((a, b) => time(a[1][order!]) - time(b[1][order!]))
      const docs = rows.map(([p, d]) => ({
        id: p.slice(prefix.length),
        data: () => d,
        ref: docRef(p),
      }))
      return { docs, empty: docs.length === 0, size: docs.length }
    },
    add: async (d: Data) => {
      if (failEventWrites && path.endsWith('/events')) throw new Error('UNAVAILABLE')
      const id = `auto${String(++counter).padStart(4, '0')}`
      store.set(`${path}/${id}`, stored(d))
      return docRef(`${path}/${id}`)
    },
    doc: (id?: string) => docRef(`${path}/${id ?? `auto${String(++counter).padStart(4, '0')}`}`),
  }
  return query
}
const db = {
  doc: docRef,
  collection: collectionRef,
  batch: () => {
    const ops: Array<() => Promise<void>> = []
    const api = {
      set: (ref: ReturnType<typeof docRef>, d: Data) => (ops.push(() => ref.set(d)), api),
      update: (ref: ReturnType<typeof docRef>, d: Data) => (ops.push(() => ref.update(d)), api),
      commit: async () => {
        for (const op of ops) await op()
      },
    }
    return api
  },
} as never

import {
  cancelInvoice,
  createInvoice,
  listInvoices,
  updateInvoiceStatus,
} from '../invoice.service.js'
import { listInvoiceEvents } from '../invoiceEvents.js'
import { markOverdueInvoicesForOrg } from '../invoiceGeneration.service.js'

const base = {
  parentId: 'p1',
  childId: 'c1',
  amount: 5000,
  currency: 'KGS' as const,
  description: 'Ноябрь',
  dueDate: '2026-12-20',
}
const events = (id: string) => listInvoiceEvents(db, 'o1', id)

beforeEach(() => {
  store.clear()
  counter = 0
  failEventWrites = false
  store.set('organizations/o1/children/c1', { branchId: null })
})

describe('resolveSourceType', () => {
  it('takes the stored source when there is one', () => {
    expect(resolveSourceType({ sourceType: 'booking' })).toBe('booking')
    expect(resolveSourceType({ sourceType: 'event_ticket', billingProfileId: 'bp' })).toBe(
      'event_ticket'
    )
  })

  it('tells older invoices apart by what they carry', () => {
    expect(resolveSourceType({ billingProfileId: 'bp1' })).toBe('monthly_tuition')
    expect(resolveSourceType({})).toBe('manual')
  })

  it('ignores a stored value it does not know', () => {
    expect(resolveSourceType({ sourceType: 'gift card' })).toBe('manual')
    expect(resolveSourceType({ sourceType: 42, billingProfileId: 'bp' })).toBe('monthly_tuition')
  })
})

describe('what an invoice is for', () => {
  it('an invoice typed in by hand says so, and remembers where it came from', async () => {
    const plain = await createInvoice(db, 'o1', base, 'admin1')
    const booking = await createInvoice(
      db,
      'o1',
      { ...base, sourceType: 'booking', sourceId: 'bk42' },
      'admin1'
    )

    expect(plain.sourceType).toBe('manual')
    expect(booking).toMatchObject({ sourceType: 'booking', sourceId: 'bk42' })
  })

  it('can be listed by source, older invoices included', async () => {
    await createInvoice(db, 'o1', base, 'admin1')
    await createInvoice(db, 'o1', { ...base, sourceType: 'course', sourceId: 'cr1' }, 'admin1')
    store.set('organizations/o1/invoices/legacy', {
      orgId: 'o1',
      billingProfileId: 'bp1', // made before the field existed
      status: 'pending',
      amount: 1,
      currency: 'KGS',
      parentId: 'p1',
      childId: 'c1',
      description: '',
      dueDate: '2026-12-01',
      createdBy: 'system',
      createdAt: { toDate: () => new Date('2026-11-01') },
      updatedAt: { toDate: () => new Date('2026-11-01') },
    })

    const courses = await listInvoices(db, 'o1', { sourceType: 'course' })
    const tuition = await listInvoices(db, 'o1', { sourceType: 'monthly_tuition' })

    expect(courses.map((i) => i.sourceId)).toEqual(['cr1'])
    expect(tuition.map((i) => i.invoiceId)).toEqual(['legacy'])
  })
})

describe('the history of an invoice', () => {
  it('starts with who created it, for how much, and for what', async () => {
    const invoice = await createInvoice(db, 'o1', { ...base, sourceType: 'booking' }, 'admin1')

    expect(await events(invoice.invoiceId)).toEqual([
      expect.objectContaining({
        type: 'created',
        cause: 'manual',
        actorRole: 'staff',
        actorId: 'admin1',
        to: 'pending',
        amount: 5000,
        sourceType: 'booking',
      }),
    ])
  })

  it('records the payment as the provider’s doing, with its payment number', async () => {
    const { invoiceId } = await createInvoice(db, 'o1', base, 'admin1')

    await updateInvoiceStatus(db, 'o1', invoiceId, 'paid', new Date(), 'txn-9')

    const last = (await events(invoiceId)).at(-1)
    expect(last).toMatchObject({
      type: 'status_changed',
      cause: 'provider_webhook',
      actorRole: 'provider',
      from: 'pending',
      to: 'paid',
      transactionId: 'txn-9',
      amount: 5000,
    })
  })

  it('does not repeat itself when the same payment is reported again', async () => {
    const { invoiceId } = await createInvoice(db, 'o1', base, 'admin1')
    await updateInvoiceStatus(db, 'o1', invoiceId, 'paid', new Date(), 'txn-9')

    await updateInvoiceStatus(db, 'o1', invoiceId, 'paid', new Date(), 'txn-9')

    expect(await events(invoiceId)).toHaveLength(2) // created, paid
  })

  it('keeps the late "failed" that was ignored, so nobody wonders what happened', async () => {
    const { invoiceId } = await createInvoice(db, 'o1', base, 'admin1')
    await updateInvoiceStatus(db, 'o1', invoiceId, 'paid', new Date(), 'txn-9')

    await updateInvoiceStatus(db, 'o1', invoiceId, 'failed', undefined, 'txn-8')

    const last = (await events(invoiceId)).at(-1)
    expect(last).toMatchObject({
      type: 'ignored',
      from: 'paid',
      to: 'failed',
      transactionId: 'txn-8',
    })
  })

  it('says who canceled the invoice', async () => {
    const { invoiceId } = await createInvoice(db, 'o1', base, 'admin1')

    await cancelInvoice(db, 'o1', invoiceId, 'admin2')

    expect((await events(invoiceId)).at(-1)).toMatchObject({
      type: 'status_changed',
      cause: 'staff_cancel',
      actorRole: 'staff',
      actorId: 'admin2',
      from: 'pending',
      to: 'canceled',
    })
  })

  it('shows the daily check that made invoices overdue, only for those that were', async () => {
    const late = await createInvoice(db, 'o1', { ...base, dueDate: '2026-11-01' }, 'admin1')
    const fine = await createInvoice(db, 'o1', { ...base, dueDate: '2026-12-30' }, 'admin1')

    const result = await markOverdueInvoicesForOrg(db, 'o1', new Date('2026-12-01T00:00:00Z'))

    expect(result.marked).toBe(1)
    expect((await events(late.invoiceId)).at(-1)).toMatchObject({
      cause: 'overdue_check',
      actorRole: 'system',
      from: 'pending',
      to: 'overdue',
    })
    expect(await events(fine.invoiceId)).toHaveLength(1)
  })

  it('is oldest first', async () => {
    const { invoiceId } = await createInvoice(db, 'o1', base, 'admin1')
    await updateInvoiceStatus(db, 'o1', invoiceId, 'paid', new Date(), 'txn-9')

    expect((await events(invoiceId)).map((e) => e.type)).toEqual(['created', 'status_changed'])
  })

  it('never stops a payment from being recorded when the history cannot be written', async () => {
    const { invoiceId } = await createInvoice(db, 'o1', base, 'admin1')
    failEventWrites = true

    const updated = await updateInvoiceStatus(db, 'o1', invoiceId, 'paid', new Date(), 'txn-9')

    expect(updated.status).toBe('paid')
  })
})
