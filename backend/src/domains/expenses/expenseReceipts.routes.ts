import multipart from '@fastify/multipart'
import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { memberBranchScope, requireOrgAdmin } from '../../infrastructure/auth/rbac.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import { docToExpense } from './expenseModel.js'
import { EXPENSES } from './expenseStore.js'
import { errorSchema, WRITE_RATE_LIMIT } from './expenseHttp.js'
import {
  contentDisposition,
  deleteReceiptFile,
  detectReceiptType,
  MAX_RECEIPT_BYTES,
  newReceiptId,
  readReceipt,
  safeReceiptName,
  saveReceipt,
} from './expenseReceipts.js'

const paramsSchema = {
  type: 'object',
  required: ['orgId', 'expenseId'],
  properties: { orgId: { type: 'string' }, expenseId: { type: 'string' } },
} as const

const tooLarge = (reply: FastifyReply) =>
  reply.code(413).send({ error: 'The file is larger than 10 MB', code: 'TOO_LARGE' })

export const expenseReceiptsRoutes: FastifyPluginAsync = async (fastify) => {
  await fastify.register(multipart, { limits: { fileSize: MAX_RECEIPT_BYTES, files: 1 } })

  // ── POST /orgs/:orgId/expenses/:expenseId/receipt — attach (or replace) the receipt ──
  fastify.post<{ Params: { orgId: string; expenseId: string } }>(
    '/orgs/:orgId/expenses/:expenseId/receipt',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Attach a receipt to an expense (photo or PDF, up to 10 MB)',
        params: paramsSchema,
        response: {
          400: errorSchema,
          401: errorSchema,
          403: errorSchema,
          404: errorSchema,
          413: errorSchema,
        },
      },
    },
    async (request, reply) => {
      const { orgId, expenseId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const ref = db.doc(`${EXPENSES(orgId)}/${expenseId}`)
      const snap = await ref.get()
      const scope = memberBranchScope(member)
      const raw = snap.data() ?? {}
      if (!snap.exists || (scope && (raw.branchId ?? null) !== scope)) {
        return reply.code(404).send({ error: 'Expense not found', code: 'EXPENSE_NOT_FOUND' })
      }

      let buffer: Buffer | null = null
      let originalName: string | undefined
      try {
        for await (const part of request.parts()) {
          if (part.type === 'file' && part.fieldname === 'file') {
            const chunks: Buffer[] = []
            for await (const chunk of part.file) chunks.push(chunk)
            if (part.file.truncated) return tooLarge(reply)
            buffer = Buffer.concat(chunks)
            originalName = part.filename
          } else if (part.type === 'file') {
            // a file under another name is not ours: read it away, or the request never ends
            part.file.resume()
          }
        }
      } catch (err) {
        const code = (err as { code?: string }).code
        if (code === 'FST_REQ_FILE_TOO_LARGE' || code === 'FST_FILES_LIMIT') return tooLarge(reply)
        throw err
      }

      if (!buffer || buffer.length === 0) {
        return reply.code(400).send({ error: 'A file is required', code: 'NO_FILE' })
      }
      const type = detectReceiptType(buffer)
      if (!type) {
        return reply.code(400).send({
          error: 'Only a photo (JPEG, PNG, WebP) or a PDF can be attached',
          code: 'UNSUPPORTED_FILE',
        })
      }

      const previousId = (raw.receipt as { id?: string } | null | undefined)?.id
      const receiptId = newReceiptId()
      const name = safeReceiptName(originalName, type)
      await saveReceipt(orgId, expenseId, receiptId, buffer, type.contentType)
      await ref.set(
        {
          receipt: {
            id: receiptId,
            name,
            contentType: type.contentType,
            bytes: buffer.length,
            uploadedBy: member.uid,
            uploadedAt: new Date(),
          },
          updatedAt: new Date(),
        },
        { merge: true }
      )
      // The expense points at the new file now; the one it replaced is no longer needed.
      if (previousId) await deleteReceiptFile(orgId, expenseId, previousId)

      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: expenseId,
        action: 'expense.updated',
        actorId: member.uid,
        actorRole: 'org_admin',
        after: { receipt: name },
      })
      const updated = await ref.get()
      return reply
        .code(201)
        .send({ ok: true, expense: docToExpense(expenseId, updated.data() ?? {}) })
    }
  )

  // ── GET /orgs/:orgId/expenses/:expenseId/receipt — the file itself ──
  fastify.get<{ Params: { orgId: string; expenseId: string } }>(
    '/orgs/:orgId/expenses/:expenseId/receipt',
    {
      schema: {
        tags: ['Expenses'],
        summary: 'Download the receipt of an expense (organization admins)',
        params: paramsSchema,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, expenseId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const snap = await getFirestore()
        .doc(`${EXPENSES(orgId)}/${expenseId}`)
        .get()
      const raw = snap.data() ?? {}
      const scope = memberBranchScope(member)
      const receipt = raw.receipt as
        | { id?: string; name?: string; contentType?: string }
        | null
        | undefined
      if (!snap.exists || (scope && (raw.branchId ?? null) !== scope) || !receipt?.id) {
        return reply.code(404).send({ error: 'Receipt not found', code: 'RECEIPT_NOT_FOUND' })
      }

      const data = await readReceipt(orgId, expenseId, receipt.id)
      if (!data) {
        return reply.code(404).send({ error: 'Receipt not found', code: 'RECEIPT_NOT_FOUND' })
      }
      const contentType = receipt.contentType ?? 'application/octet-stream'
      return reply
        .header('Content-Type', contentType)
        .header(
          'Content-Disposition',
          contentDisposition(
            contentType === 'application/pdf' ? 'attachment' : 'inline',
            receipt.name ?? 'receipt'
          )
        )
        .header('X-Content-Type-Options', 'nosniff')
        .header('Content-Security-Policy', "default-src 'none'; sandbox")
        .header('Cache-Control', 'private, no-store')
        .send(data)
    }
  )

  // ── DELETE /orgs/:orgId/expenses/:expenseId/receipt — take the receipt off ──
  fastify.delete<{ Params: { orgId: string; expenseId: string } }>(
    '/orgs/:orgId/expenses/:expenseId/receipt',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Expenses'],
        summary: 'Remove the receipt of an expense (organization admins)',
        params: paramsSchema,
        response: { 401: errorSchema, 403: errorSchema, 404: errorSchema },
      },
    },
    async (request, reply) => {
      const { orgId, expenseId } = request.params
      const member = await requireOrgAdmin(request, reply, orgId)
      if (reply.sent) return

      const db = getFirestore()
      const ref = db.doc(`${EXPENSES(orgId)}/${expenseId}`)
      const snap = await ref.get()
      const raw = snap.data() ?? {}
      const scope = memberBranchScope(member)
      const receipt = raw.receipt as { id?: string; name?: string } | null | undefined
      if (!snap.exists || (scope && (raw.branchId ?? null) !== scope) || !receipt?.id) {
        return reply.code(404).send({ error: 'Receipt not found', code: 'RECEIPT_NOT_FOUND' })
      }

      await ref.set({ receipt: null, updatedAt: new Date() }, { merge: true })
      await deleteReceiptFile(orgId, expenseId, receipt.id)
      writeAudit({
        db,
        orgId,
        entityType: 'expense',
        entityId: expenseId,
        action: 'expense.updated',
        actorId: member.uid,
        actorRole: 'org_admin',
        before: { receipt: receipt.name ?? null },
        after: { receipt: null },
      })
      return { ok: true }
    }
  )
}
