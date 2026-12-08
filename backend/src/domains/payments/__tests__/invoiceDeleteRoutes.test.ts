/**
 * Clearing out invoices that should not be there: what may go, what may not, and that
 * the money history stays whole. Real routes over an in-memory Firestore.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { resetStore, store } from '../../expenses/__tests__/fakeFirestore.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgAdmin: async (
    _req: unknown,
    reply: { code: (n: number) => { send: (b: unknown) => void } }
  ) => {
    if (member.role !== 'org_admin') {
      reply.code(403).send({ error: 'Only organization admins can perform this action' })
      return null
    }
    return member
  },
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))

vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})

const audit = vi.fn()
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: (o: unknown) => audit(o) }))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { invoiceDeleteRoutes } = await import('../invoiceDelete.routes.js')
  await app.register(invoiceDeleteRoutes)
  await app.ready()
  return app
}

const ts = (iso: string) => ({ toDate: () => new Date(iso) })
function invoice(id: string, over: Record<string, unknown> = {}) {
  store.set(`organizations/o1/invoices/${id}`, {
    orgId: 'o1',
    parentId: 'p1',
    childId: 'c1',
    amount: 5000,
    currency: 'KGS',
    description: 'Июль',
    dueDate: '2026-07-15',
    status: 'overdue',
    sourceType: 'monthly_tuition',
    branchId: null,
    refunds: [],
    createdBy: 'system',
    createdAt: ts('2026-07-01T06:00:00Z'),
    updatedAt: ts('2026-07-01T06:00:00Z'),
    ...over,
  })
  store.set(`organizations/o1/invoices/${id}/events/e1`, { type: 'created' })
}
const has = (id: string) => store.has(`organizations/o1/invoices/${id}`)
const left = (prefix: string) => [...store.keys()].filter((k) => k.startsWith(prefix))

describe('deleting invoices', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    resetStore()
    audit.mockClear()
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const del = (id: string) => app.inject({ method: 'DELETE', url: `/orgs/o1/invoices/${id}` })
  const clear = () => app.inject({ method: 'POST', url: '/orgs/o1/invoices/delete-canceled' })

  it.each(['overdue', 'pending', 'upcoming', 'canceled', 'failed', 'expired'])(
    'removes an invoice that is %s, with its history',
    async (status) => {
      invoice('i1', { status })
      store.set('organizations/o1/payments/old', { invoiceId: 'i1', voided: true, amount: 100 })
      store.set('organizations/o1/payments/other', { invoiceId: 'i2', voided: false, amount: 100 })

      const res = await del('i1')

      expect(res.statusCode).toBe(200)
      expect(has('i1')).toBe(false)
      expect(left('organizations/o1/invoices/i1/')).toEqual([])
      expect(store.has('organizations/o1/payments/old')).toBe(false)
      // another invoice's payment is left alone
      expect(store.has('organizations/o1/payments/other')).toBe(true)
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'invoice.deleted', entityId: 'i1' })
      )
    }
  )

  it('removes a canceled invoice for a booking too: nothing was paid', async () => {
    invoice('b1', { status: 'canceled', sourceType: 'booking' })
    expect((await del('b1')).statusCode).toBe(200)
  })

  it('keeps an invoice that was paid, however it was paid', async () => {
    invoice('finik', { status: 'paid', paidAt: ts('2026-07-20T06:00:00Z') })
    invoice('part', { status: 'pending', paidAmount: 2000, ledger: true })

    for (const id of ['finik', 'part']) {
      const res = await del(id)
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('HAS_PAYMENTS')
      expect(has(id)).toBe(true)
    }
  })

  it('keeps an invoice that had money refunded', async () => {
    invoice('r1', {
      status: 'canceled',
      refunds: [
        {
          id: 'x',
          amount: 100,
          reason: 'x',
          method: 'cash',
          at: ts('2026-07-20T06:00:00Z'),
          byUid: 'a',
        },
      ],
    })
    const res = await del('r1')
    expect(res.statusCode).toBe(409)
    expect(res.json().code).toBe('HAS_REFUNDS')
  })

  it("is for admins only, and an admin of one branch only deletes their branch's", async () => {
    invoice('b2', { branchId: 'b2' })
    member = { uid: 's1', role: 'specialist' }
    expect((await del('b2')).statusCode).toBe(403)

    member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
    expect((await del('b2')).statusCode).toBe(404)
    expect((await del('nope')).statusCode).toBe(404)
    expect(has('b2')).toBe(true)
  })

  describe('clearing the canceled ones', () => {
    it('deletes every canceled invoice and nothing else', async () => {
      invoice('c1', { status: 'canceled' })
      invoice('c2', { status: 'canceled', sourceType: 'booking' })
      invoice('live', { status: 'overdue' })
      invoice('paid', { status: 'paid', paidAt: ts('2026-07-20T06:00:00Z') })

      const res = await clear()

      expect(res.json()).toMatchObject({ ok: true, deleted: 2, moreRemain: false })
      expect([has('c1'), has('c2'), has('live'), has('paid')]).toEqual([false, false, true, true])
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ after: { count: 2, bulk: true } })
      )
    })

    it('skips a canceled invoice that has money behind it', async () => {
      invoice('c1', { status: 'canceled' })
      invoice('c2', { status: 'canceled', paidAmount: 100 })
      expect((await clear()).json().deleted).toBe(1)
      expect(has('c2')).toBe(true)
    })

    it('only clears the branch of an admin of one branch', async () => {
      invoice('c1', { status: 'canceled', branchId: 'b1' })
      invoice('c2', { status: 'canceled', branchId: 'b2' })
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }

      expect((await clear()).json().deleted).toBe(1)
      expect([has('c1'), has('c2')]).toEqual([false, true])
    })

    it('says so when there is nothing to clear, and is for admins only', async () => {
      expect((await clear()).json()).toMatchObject({ deleted: 0 })
      expect(audit).not.toHaveBeenCalled()
      member = { uid: 's1', role: 'specialist' }
      expect((await clear()).statusCode).toBe(403)
    })
  })
})
