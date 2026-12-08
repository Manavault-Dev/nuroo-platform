/**
 * The receipt kept with an expense: what is accepted, who can see it, and what happens to the
 * file when the receipt is replaced or the expense is deleted.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { files, resetStore, store } from './fakeFirestore.js'
import { contentDisposition, detectReceiptType, safeReceiptName } from '../expenseReceipts.js'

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
  const { fakeFirestore, fakeBucket } = await import('./fakeFirestore.js')
  return { getFirestore: () => fakeFirestore, getStorageBucket: async () => fakeBucket }
})

vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  const { expensesDomain } = await import('../index.js')
  await app.register(expensesDomain)
  await app.ready()
  return app
}

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)])
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32, 2),
])
const PDF = Buffer.from('%PDF-1.7\n%fake pdf body')
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from('WEBP'),
  Buffer.alloc(16, 3),
])
const EXE = Buffer.from('MZ\x90\x00 not a receipt')

function multipartBody(content: Buffer | null, filename = 'check.jpg', field = 'file') {
  const boundary = '----nuroo-test-boundary'
  const parts: Buffer[] = []
  if (content) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`
      ),
      content,
      Buffer.from('\r\n')
    )
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`))
  return {
    payload: Buffer.concat(parts),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  }
}

describe('receipt file rules', () => {
  it('knows a photo or a PDF by its first bytes, whatever the name says', () => {
    expect(detectReceiptType(JPEG)?.contentType).toBe('image/jpeg')
    expect(detectReceiptType(PNG)?.contentType).toBe('image/png')
    expect(detectReceiptType(WEBP)?.contentType).toBe('image/webp')
    expect(detectReceiptType(PDF)?.contentType).toBe('application/pdf')
    expect(detectReceiptType(EXE)).toBeNull()
    expect(detectReceiptType(Buffer.from('<html><script>'))).toBeNull()
    expect(detectReceiptType(Buffer.alloc(0))).toBeNull()
  })

  it('shows a plain name, without folders or odd characters', () => {
    const jpg = { contentType: 'image/jpeg', ext: 'jpg' }
    expect(safeReceiptName('..\\..\\secret\\чек март.pdf', jpg)).toBe('чек март.pdf')
    expect(safeReceiptName('/etc/passwd', jpg)).toBe('passwd')
    expect(safeReceiptName('a"b\u0000c.jpg', jpg)).toBe('abc.jpg')
    expect(safeReceiptName('', jpg)).toBe('receipt.jpg')
    expect(safeReceiptName('..', jpg)).toBe('receipt.jpg')
    expect(safeReceiptName(undefined, jpg)).toBe('receipt.jpg')
    const long = safeReceiptName(`${'я'.repeat(300)}.pdf`, jpg)
    expect(long.length).toBeLessThanOrEqual(120)
    expect(long.endsWith('.pdf')).toBe(true)
  })

  it('writes a download name that is safe in a header and keeps the real one', () => {
    const header = contentDisposition('attachment', 'чек "март".pdf')
    expect(header).toContain('attachment; filename="')
    expect(header).toContain("filename*=UTF-8''%D1%87%D0%B5%D0%BA")
    expect(header.split('filename="')[1].split('"')[0]).not.toMatch(/[^\x20-\x7e]|\\/)
  })
})

describe('receipt routes', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    resetStore()
    member = { uid: 'admin1', role: 'org_admin', branchId: null }
    store.set('organizations/o1/branches/b1', { name: 'Центральный' })
    store.set('organizations/o1/branches/b2', { name: 'Южный' })
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const addExpense = async (branchId?: string) =>
    (
      await app.inject({
        method: 'POST',
        url: '/orgs/o1/expenses',
        payload: {
          amount: 500,
          date: '2026-11-10',
          categoryId: 'rent',
          paymentMethod: 'cash',
          ...(branchId ? { branchId } : {}),
        },
      })
    ).json().expense.id as string
  const upload = (id: string, content: Buffer | null, filename?: string, field?: string) =>
    app.inject({
      method: 'POST',
      url: `/orgs/o1/expenses/${id}/receipt`,
      ...multipartBody(content, filename, field),
    })
  const download = (id: string) =>
    app.inject({ method: 'GET', url: `/orgs/o1/expenses/${id}/receipt` })

  it('is attached to the expense and shown in its details', async () => {
    const id = await addExpense()

    const res = await upload(id, PDF, 'март.pdf')

    expect(res.statusCode).toBe(201)
    expect(res.json().expense.receipt).toEqual({
      name: 'март.pdf',
      contentType: 'application/pdf',
      bytes: PDF.length,
    })
    expect(files.size).toBe(1)
  })

  it('comes back as the same file, private and never guessed at by the browser', async () => {
    const id = await addExpense()
    await upload(id, JPEG, 'check.jpg')

    const res = await download(id)

    expect(res.statusCode).toBe(200)
    expect(res.rawPayload.equals(JPEG)).toBe(true)
    expect(res.headers['content-type']).toBe('image/jpeg')
    expect(res.headers['content-disposition']).toContain('inline')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['content-security-policy']).toContain('sandbox')
    expect(res.headers['cache-control']).toBe('private, no-store')
  })

  it('is offered as a download when it is a PDF', async () => {
    const id = await addExpense()
    await upload(id, PDF, 'check.pdf')
    expect((await download(id)).headers['content-disposition']).toContain('attachment')
  })

  it('takes a PNG and a WebP too', async () => {
    const id = await addExpense()
    expect((await upload(id, PNG, 'a.png')).statusCode).toBe(201)
    expect((await upload(id, WEBP, 'a.webp')).statusCode).toBe(201)
  })

  it("is refused when it is not a photo or a PDF, even with a photo's name", async () => {
    const id = await addExpense()

    const res = await upload(id, EXE, 'check.jpg')

    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('UNSUPPORTED_FILE')
    expect(files.size).toBe(0)
  })

  it('is refused when no file is sent', async () => {
    const id = await addExpense()
    expect((await upload(id, null)).json().code).toBe('NO_FILE')
    expect((await upload(id, JPEG, 'a.jpg', 'photo')).json().code).toBe('NO_FILE')
  })

  it('is refused above ten megabytes', async () => {
    const id = await addExpense()
    const big = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(10 * 1024 * 1024 + 1)])

    const res = await upload(id, big)

    expect(res.statusCode).toBe(413)
    expect(res.json().code).toBe('TOO_LARGE')
    expect(files.size).toBe(0)
  })

  it('replaces the earlier receipt and leaves no old file behind', async () => {
    const id = await addExpense()
    await upload(id, JPEG, 'old.jpg')
    const [oldKey] = [...files.keys()]

    await upload(id, PDF, 'new.pdf')

    expect(files.size).toBe(1)
    expect(files.has(oldKey)).toBe(false)
    expect((await download(id)).rawPayload.equals(PDF)).toBe(true)
  })

  it('can be taken off, and then there is nothing to download', async () => {
    const id = await addExpense()
    await upload(id, JPEG)

    const res = await app.inject({ method: 'DELETE', url: `/orgs/o1/expenses/${id}/receipt` })

    expect(res.statusCode).toBe(200)
    expect(files.size).toBe(0)
    expect((await download(id)).statusCode).toBe(404)
    expect(
      (await app.inject({ method: 'DELETE', url: `/orgs/o1/expenses/${id}/receipt` })).statusCode
    ).toBe(404)
  })

  it('goes away with its expense', async () => {
    const id = await addExpense()
    await upload(id, JPEG)

    await app.inject({ method: 'DELETE', url: `/orgs/o1/expenses/${id}` })

    expect(files.size).toBe(0)
  })

  it('is 404 for an expense that does not exist or has no receipt', async () => {
    expect((await upload('nope', JPEG)).statusCode).toBe(404)
    expect((await download('nope')).statusCode).toBe(404)
    expect((await download(await addExpense())).statusCode).toBe(404)
  })

  it('is for admins only', async () => {
    const id = await addExpense()
    await upload(id, JPEG)
    member = { uid: 's1', role: 'specialist' }

    expect((await upload(id, JPEG)).statusCode).toBe(403)
    expect((await download(id)).statusCode).toBe(403)
    expect(
      (await app.inject({ method: 'DELETE', url: `/orgs/o1/expenses/${id}/receipt` })).statusCode
    ).toBe(403)
  })

  it("stays within the branch: another branch's receipt is not even found", async () => {
    const other = await addExpense('b2')
    await upload(other, JPEG)
    member = { uid: 'admin2', role: 'org_admin', branchId: 'b1' }

    expect((await download(other)).statusCode).toBe(404)
    expect((await upload(other, PDF)).statusCode).toBe(404)
    expect(
      (await app.inject({ method: 'DELETE', url: `/orgs/o1/expenses/${other}/receipt` })).statusCode
    ).toBe(404)

    const own = await addExpense()
    expect((await upload(own, JPEG)).statusCode).toBe(201)
  })
})
