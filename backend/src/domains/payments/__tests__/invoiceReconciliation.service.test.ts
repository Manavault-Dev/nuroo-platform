/**
 * Reconciliation as it runs: the real service over an in-memory Firestore, with a stand-in
 * for the payment provider whose answers each test chooses.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMemoryDb } from './memoryDb.js'
import type { PaymentStatus } from '../providers/PaymentProvider.interface.js'

vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('@sentry/node', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('firebase-admin', () => ({
  default: {
    firestore: { FieldValue: { serverTimestamp: () => new Date('2026-12-12T04:00:00Z') } },
  },
}))
vi.mock('../providers/registry.js', () => ({ getOrgPaymentProvider: vi.fn() }))

const { db, store, ts } = createMemoryDb()
import { reconcileOrgInvoices } from '../invoiceReconciliation.service.js'
import { listInvoiceEvents } from '../invoiceEvents.js'
import { getOrgPaymentProvider } from '../providers/registry.js'

const NOW = new Date('2026-12-12T04:00:00Z')

/** answers by payment id; a value that is an Error is thrown, like a failed request */
function providerSaying(answers: Record<string, PaymentStatus | Error>) {
  const asked: string[] = []
  return {
    asked,
    provider: {
      name: 'finik',
      getPaymentStatus: async (id: string) => {
        asked.push(id)
        const a = answers[id]
        if (a instanceof Error) throw a
        return a ?? 'pending'
      },
    } as never,
  }
}

function invoice(id: string, over: Record<string, unknown> = {}) {
  store.set(`organizations/o1/invoices/${id}`, {
    orgId: 'o1',
    parentId: 'p1',
    childId: 'c1',
    amount: 5000,
    currency: 'KGS',
    description: 'Декабрь',
    dueDate: '2026-12-10',
    status: 'pending',
    providerPaymentId: `pay-${id}`,
    paymentUrl: `https://pay/${id}`,
    sourceType: 'monthly_tuition',
    createdBy: 'system',
    createdAt: ts('2026-12-01T00:00:00Z'),
    updatedAt: ts('2026-12-01T00:00:00Z'),
    ...over,
  })
}
const status = (id: string) => store.get(`organizations/o1/invoices/${id}`)?.status
const incidents = () => [...store.entries()].filter(([p]) => p.startsWith('paymentIncidents/'))

beforeEach(() => {
  store.clear()
  vi.mocked(getOrgPaymentProvider).mockReset()
})

describe('when everything agrees', () => {
  it('changes nothing and says so', async () => {
    invoice('a')
    invoice('b', { status: 'paid', paidAt: ts('2026-12-10T10:00:00Z') })
    const { provider } = providerSaying({ 'pay-a': 'pending', 'pay-b': 'paid' })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(result).toMatchObject({
      checked: 2,
      matched: 2,
      healed: 0,
      errors: 0,
      discrepancies: [],
    })
    expect(status('a')).toBe('pending')
    expect(incidents()).toHaveLength(0)
  })
})

describe('a payment the provider has and we missed', () => {
  it('is recorded as paid, and the history says it was found by reconciliation', async () => {
    invoice('a')
    const { provider } = providerSaying({ 'pay-a': 'paid' })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(status('a')).toBe('paid')
    expect(result).toMatchObject({ healed: 1, newIncidents: 0 })
    expect(result.discrepancies).toEqual([
      expect.objectContaining({
        invoiceId: 'a',
        kind: 'paid_at_provider',
        ours: 'pending',
        provider: 'paid',
      }),
    ])
    const last = (await listInvoiceEvents(db, 'o1', 'a')).at(-1)
    expect(last).toMatchObject({
      type: 'status_changed',
      cause: 'reconciliation',
      actorRole: 'provider',
      from: 'pending',
      to: 'paid',
      transactionId: 'pay-a',
    })
  })

  it('also finds one we had already marked overdue', async () => {
    invoice('late', { status: 'overdue' })
    const { provider } = providerSaying({ 'pay-late': 'paid' })

    await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(status('late')).toBe('paid')
  })

  it('does not stop reminders to a parent who already paid: the invoice is simply paid now', async () => {
    invoice('a')
    const { provider } = providerSaying({ 'pay-a': 'paid' })
    await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    const second = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(second.healed).toBe(0) // nothing left to find
  })
})

describe('things only a person can sort out', () => {
  it('an invoice we call paid that the provider says failed is raised, and left as it is', async () => {
    invoice('a', { status: 'paid', paidAt: ts('2026-12-10T10:00:00Z') })
    const { provider } = providerSaying({ 'pay-a': 'failed' })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(status('a')).toBe('paid') // never changed by a program
    expect(result).toMatchObject({ newIncidents: 1, healed: 0 })
    expect(incidents()[0][1]).toMatchObject({
      kind: 'paid_not_confirmed',
      invoiceId: 'a',
      orgId: 'o1',
      status: 'failed',
      resolved: false,
    })
  })

  it('does not raise an invoice we refunded: money given back may no longer read as paid', async () => {
    invoice('a', {
      status: 'paid',
      paidAt: ts('2026-12-10T10:00:00Z'),
      refunds: [
        {
          id: 'r1',
          amount: 5000,
          reason: 'x',
          method: 'provider_cabinet',
          at: new Date(),
          byUid: 'a1',
        },
      ],
    })
    const { provider, asked } = providerSaying({ 'pay-a': 'canceled' })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(asked).toEqual([])
    expect(result.newIncidents).toBe(0)
    expect(incidents()).toHaveLength(0)
  })

  it('a link that no longer works is raised, so parents are not told to use it', async () => {
    invoice('a')
    const { provider } = providerSaying({ 'pay-a': 'expired' })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(status('a')).toBe('pending')
    expect(result.discrepancies[0]).toMatchObject({ kind: 'link_dead' })
    expect(incidents()[0][1]).toMatchObject({ kind: 'payment_link_dead', invoiceId: 'a' })
  })

  it('a payment the provider has never heard of is raised', async () => {
    invoice('a')
    const { provider } = providerSaying({ 'pay-a': new Error('Finik status check failed: 404') })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(result.discrepancies[0]).toMatchObject({
      kind: 'unknown_at_provider',
      provider: 'not found',
    })
    expect(incidents()[0][1]).toMatchObject({ kind: 'unknown_at_provider' })
  })

  it('the same problem seen again tomorrow is not a new incident', async () => {
    invoice('a')
    const { provider } = providerSaying({ 'pay-a': 'expired' })

    const first = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })
    const again = await reconcileOrgInvoices(db, 'o1', {
      now: new Date('2026-12-13T04:00:00Z'),
      provider,
    })

    expect(first.newIncidents).toBe(1)
    expect(again.newIncidents).toBe(0)
    expect(incidents()).toHaveLength(1)
    expect(again.discrepancies).toHaveLength(1) // still reported in the run, just not re-raised
  })

  it('closes the incident by itself once the problem is gone', async () => {
    invoice('a')
    await reconcileOrgInvoices(db, 'o1', {
      now: NOW,
      provider: providerSaying({ 'pay-a': 'expired' }).provider,
    })
    expect(incidents()[0][1].resolved).toBe(false)

    // the link was reissued: the provider is waiting for the payment again
    const fixed = await reconcileOrgInvoices(db, 'o1', {
      now: NOW,
      provider: providerSaying({ 'pay-a': 'pending' }).provider,
    })

    expect(fixed.resolvedIncidents).toBe(1)
    expect(incidents()[0][1]).toMatchObject({ resolved: true, resolvedBy: 'system' })
  })

  it('a payment found later also closes the incident for that invoice', async () => {
    invoice('a')
    await reconcileOrgInvoices(db, 'o1', {
      now: NOW,
      provider: providerSaying({ 'pay-a': 'expired' }).provider,
    })

    await reconcileOrgInvoices(db, 'o1', {
      now: NOW,
      provider: providerSaying({ 'pay-a': 'paid' }).provider,
    })

    expect(status('a')).toBe('paid')
    expect(incidents()[0][1].resolved).toBe(true)
  })
})

describe('what it does not touch', () => {
  it('ignores canceled, failed and expired invoices and ones not paid recently', async () => {
    invoice('canceled', { status: 'canceled' })
    invoice('failed', { status: 'failed' })
    invoice('old', { status: 'paid', paidAt: ts('2026-10-01T10:00:00Z') })
    invoice('nolink', { providerPaymentId: undefined })
    const { provider, asked } = providerSaying({})

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(asked).toEqual([])
    expect(result.checked).toBe(0)
  })

  it('"pending" from the provider never raises an alarm about an invoice we call paid', async () => {
    invoice('a', { status: 'paid', paidAt: ts('2026-12-10T10:00:00Z') })
    const { provider } = providerSaying({ 'pay-a': 'pending' })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(result).toMatchObject({ inconclusive: 1, newIncidents: 0 })
    expect(incidents()).toHaveLength(0)
  })

  it('an organization without a connected provider has nothing to compare', async () => {
    invoice('a')
    vi.mocked(getOrgPaymentProvider).mockResolvedValue(null)

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW })

    expect(result).toMatchObject({ providerConfigured: false, checked: 0 })
  })
})

describe('when the provider is unreachable, and when there is a lot to check', () => {
  it('a failed lookup is counted, not mistaken for a discrepancy, and the others go on', async () => {
    invoice('a')
    invoice('b')
    const { provider } = providerSaying({ 'pay-a': new Error('network down'), 'pay-b': 'paid' })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(result).toMatchObject({ errors: 1, healed: 1 })
    expect(status('a')).toBe('pending')
    expect(incidents()).toHaveLength(0)
  })

  it('asks about at most a fixed number per run, unpaid first, and says it was not all', async () => {
    for (let i = 0; i < 205; i++) invoice(`u${i}`)
    invoice('paid', { status: 'paid', paidAt: ts('2026-12-10T10:00:00Z') })
    const { provider, asked } = providerSaying({})

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(result.checked).toBe(200)
    expect(result.partial).toBe(true)
    expect(asked).not.toContain('pay-paid') // the paid one waits: unpaid money comes first
  })
})

describe('a dry run', () => {
  it('reports what it found and writes nothing', async () => {
    invoice('a')
    invoice('b')
    const { provider } = providerSaying({ 'pay-a': 'paid', 'pay-b': 'expired' })

    const result = await reconcileOrgInvoices(db, 'o1', { now: NOW, provider, apply: false })

    expect(result.dryRun).toBe(true)
    expect(result.discrepancies.map((d) => d.kind).sort()).toEqual([
      'link_dead',
      'paid_at_provider',
    ])
    expect(result).toMatchObject({ healed: 0, newIncidents: 0 })
    expect(status('a')).toBe('pending')
    expect(incidents()).toHaveLength(0)
    expect([...store.keys()].some((k) => k.includes('reconciliationRuns'))).toBe(false)
  })
})

describe('the record of each run', () => {
  it('keeps what was checked and found, one record per day', async () => {
    invoice('a')
    invoice('b')
    const { provider } = providerSaying({ 'pay-a': 'paid', 'pay-b': 'pending' })

    await reconcileOrgInvoices(db, 'o1', { now: NOW, provider })

    expect(store.get('organizations/o1/reconciliationRuns/2026-12-12')).toMatchObject({
      checked: 2,
      matched: 1,
      healed: 1,
      errors: 0,
      discrepancies: [expect.objectContaining({ invoiceId: 'a', kind: 'paid_at_provider' })],
    })
  })
})
