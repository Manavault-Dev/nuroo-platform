/**
 * Refunds and receipts, end to end: the real routes over an in-memory Firestore.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { createMemoryDb } from './memoryDb.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }
let caller = { uid: 'admin1' }
type Reply = { code: (n: number) => { send: (b: unknown) => void } }
vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgAdmin: async (_req: unknown, reply: Reply) => {
    if (member.role !== 'org_admin') {
      reply.code(403).send({ error: 'Only organization admins can perform this action' })
      return null
    }
    return member
  },
  requireOrgMember: async () => member,
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))
vi.mock('../../../config/index.js', () => ({ config: {} }))
vi.mock('firebase-admin', () => ({
  default: { firestore: { FieldValue: { serverTimestamp: () => new Date() } } },
}))
vi.mock('../providers/registry.js', () => ({ getOrgPaymentProvider: async () => null }))

const { db, store, ts } = createMemoryDb()
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))

const REQ = (n: number) => `req-0000000${n}`

describe('refunds and receipts (routes)', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    store.clear()
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    caller = { uid: 'admin1' }
    store.set('organizations/o1', { name: 'Центр «Радуга»' })
    store.set('users/p1', { name: 'Бекова Мээрим' })
    store.set('organizations/o1/children/c1', { name: 'Айдана Бекова' })
    store.set('organizations/o1/invoices/paid1', {
      orgId: 'o1',
      parentId: 'p1',
      childId: 'c1',
      branchId: 'b1',
      amount: 5000,
      currency: 'KGS',
      description: 'Декабрь',
      dueDate: '2026-12-10',
      status: 'paid',
      paidAt: ts('2026-12-05T10:00:00Z'),
      providerPaymentId: 'fin-123',
      createdBy: 'system',
      createdAt: ts('2026-12-01T00:00:00Z'),
      updatedAt: ts('2026-12-01T00:00:00Z'),
    })
    store.set('organizations/o1/invoices/open1', {
      orgId: 'o1',
      parentId: 'p1',
      childId: 'c1',
      amount: 5000,
      currency: 'KGS',
      description: 'Январь',
      dueDate: '2027-01-10',
      status: 'pending',
      createdBy: 'system',
      createdAt: ts('2026-12-01T00:00:00Z'),
      updatedAt: ts('2026-12-01T00:00:00Z'),
    })
    app = Fastify({ logger: false })
    app.addHook('onRequest', async (request) => {
      ;(request as unknown as { user: unknown }).user = caller
    })
    const { invoiceRefundRoutes } = await import('../invoiceRefund.routes.js')
    const { invoiceReceiptRoutes } = await import('../invoiceReceipt.routes.js')
    await app.register(invoiceRefundRoutes)
    await app.register(invoiceReceiptRoutes)
    await app.ready()
  })
  afterEach(async () => {
    await app.close()
  })

  const refund = (payload: Record<string, unknown>, id = 'paid1') =>
    app.inject({
      method: 'POST',
      url: `/orgs/o1/invoices/${id}/refunds`,
      payload: {
        requestId: REQ(1),
        amount: 1500,
        reason: 'Занятие отменено',
        method: 'cash',
        ...payload,
      },
    })

  describe('refunds', () => {
    it('records a refund and answers with the invoice, still paid', async () => {
      const res = await refund({})

      expect(res.statusCode).toBe(201)
      expect(res.json().invoice.status).toBe('paid')
      expect(res.json().invoice.refunds).toHaveLength(1)
      expect(res.json().invoice.refunds[0]).toMatchObject({ amount: 1500, method: 'cash' })
    })

    it('answers a repeated request with 200 and records nothing new', async () => {
      await refund({})
      const again = await refund({})

      expect(again.statusCode).toBe(200)
      expect(again.json().duplicate).toBe(true)
      expect(again.json().invoice.refunds).toHaveLength(1)
    })

    it('says how much is left when asked for too much', async () => {
      await refund({ amount: 4000 })
      const res = await refund({ requestId: REQ(2), amount: 1500 })

      expect(res.statusCode).toBe(409)
      expect(res.json()).toMatchObject({ code: 'EXCEEDS_PAID', left: 1000 })
    })

    it('refuses an unpaid invoice with 409', async () => {
      const res = await refund({}, 'open1')
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('NOT_PAID')
    })

    it('refuses a malformed request before touching anything', async () => {
      expect((await refund({ amount: -1 })).statusCode).toBe(400)
      expect((await refund({ reason: '' })).statusCode).toBe(400)
      expect((await refund({ method: 'bitcoin' })).statusCode).toBe(400)
      expect((await refund({ requestId: 'short' })).statusCode).toBe(400)
      expect(
        (store.get('organizations/o1/invoices/paid1') as { refunds?: unknown }).refunds
      ).toBeUndefined()
    })

    it('is for organization admins only', async () => {
      member = { uid: 'spec1', role: 'specialist', branchId: null }
      expect((await refund({})).statusCode).toBe(403)
    })

    it('keeps a branch administrator to their own branch', async () => {
      member = { uid: 'admin2', role: 'org_admin', branchId: 'other-branch' }
      expect((await refund({})).statusCode).toBe(403)
      member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }
      expect((await refund({})).statusCode).toBe(201)
    })

    it('says 404 for an invoice that is not there', async () => {
      expect((await refund({}, 'ghost')).statusCode).toBe(404)
    })
  })

  describe('receipts', () => {
    const staffReceipt = (id = 'paid1') =>
      app.inject({ method: 'GET', url: `/orgs/o1/invoices/${id}/receipt` })
    const parentReceipt = (id = 'paid1') =>
      app.inject({ method: 'GET', url: `/api/parent/invoices/o1/${id}/receipt` })

    it('gives the staff a receipt for a paid invoice, marked as not fiscal', async () => {
      const res = await staffReceipt()

      expect(res.statusCode).toBe(200)
      expect(res.json().receipt).toMatchObject({
        number: 'NP-202612-PAID1',
        orgName: 'Центр «Радуга»',
        parentName: 'Бекова Мээрим',
        childName: 'Айдана Бекова',
        amount: 5000,
        currency: 'KGS',
        fiscal: false,
        refundedTotal: 0,
        netAmount: 5000,
      })
    })

    it('shows refunds on the receipt without the organization’s reasons', async () => {
      await refund({ amount: 1500, reason: 'Секретная причина' })
      const { receipt } = (await staffReceipt()).json()

      expect(receipt.refundedTotal).toBe(1500)
      expect(receipt.netAmount).toBe(3500)
      expect(JSON.stringify(receipt)).not.toContain('Секретная причина')
      expect(JSON.stringify(receipt)).not.toContain('admin1')
    })

    it('has no receipt for an invoice that is not paid', async () => {
      expect((await staffReceipt('open1')).statusCode).toBe(409)
      expect((await staffReceipt('ghost')).statusCode).toBe(404)
    })

    it('keeps a branch administrator’s staff to their branch', async () => {
      member = { uid: 's', role: 'specialist', branchId: 'other-branch' }
      expect((await staffReceipt()).statusCode).toBe(403)
    })

    it('gives a parent the receipt of their own invoice', async () => {
      caller = { uid: 'p1' }
      const res = await parentReceipt()

      expect(res.statusCode).toBe(200)
      expect(res.json().receipt.number).toMatch(/^NP-202612-/)
    })

    it('treats another parent’s invoice as one that does not exist', async () => {
      caller = { uid: 'someone-else' }
      const res = await parentReceipt()

      expect(res.statusCode).toBe(404)
      expect(JSON.stringify(res.json())).not.toContain('Бекова')
    })

    it('does not give a parent a receipt for an invoice they have not paid', async () => {
      caller = { uid: 'p1' }
      expect((await parentReceipt('open1')).statusCode).toBe(409)
    })
  })
})
