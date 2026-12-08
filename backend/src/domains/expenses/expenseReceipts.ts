/**
 * The receipt or document kept with an expense: which files are accepted, how they are
 * named, and how they are stored. Files are private — they leave only through an admin's
 * request, never by a public address.
 */
import { randomUUID } from 'node:crypto'
import { getStorageBucket } from '../../infrastructure/database/firebase.js'

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024

export interface ReceiptType {
  contentType: string
  ext: string
}

const startsWith = (buf: Buffer, bytes: number[], at = 0) =>
  buf.length >= at + bytes.length && bytes.every((b, i) => buf[at + i] === b)

/**
 * What the file really is, from its first bytes — not from the name or type the sender
 * claims. A photo of a receipt or a PDF; anything else is not kept.
 */
export function detectReceiptType(buf: Buffer): ReceiptType | null {
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { contentType: 'image/jpeg', ext: 'jpg' }
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { contentType: 'image/png', ext: 'png' }
  }
  if (startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { contentType: 'image/webp', ext: 'webp' }
  }
  if (startsWith(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { contentType: 'application/pdf', ext: 'pdf' }
  }
  return null
}

/** The name to show for the file: no folders, no control characters, a sensible length. */
export function safeReceiptName(raw: string | undefined, type: ReceiptType): string {
  const base = (raw ?? '').split(/[\\/]/).pop() ?? ''
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f"]/g, '').trim()
  if (!cleaned || cleaned === '.' || cleaned === '..') return `receipt.${type.ext}`
  if (cleaned.length <= 120) return cleaned
  const dot = cleaned.lastIndexOf('.')
  const ext = dot > 0 && cleaned.length - dot <= 10 ? cleaned.slice(dot) : ''
  return cleaned.slice(0, 120 - ext.length) + ext
}

export const newReceiptId = () => randomUUID()

export const receiptKey = (orgId: string, expenseId: string, receiptId: string) =>
  `orgs/${orgId}/expenseReceipts/${expenseId}/${receiptId}`

export async function saveReceipt(
  orgId: string,
  expenseId: string,
  receiptId: string,
  data: Buffer,
  contentType: string
): Promise<void> {
  const bucket = await getStorageBucket()
  await bucket.file(receiptKey(orgId, expenseId, receiptId)).save(data, {
    contentType,
    metadata: { contentType, cacheControl: 'private, max-age=0' },
  })
}

/** The stored file, or null when it is gone. */
export async function readReceipt(
  orgId: string,
  expenseId: string,
  receiptId: string
): Promise<Buffer | null> {
  const bucket = await getStorageBucket()
  try {
    const [data] = await bucket.file(receiptKey(orgId, expenseId, receiptId)).download()
    return data
  } catch (err) {
    if ((err as { code?: number }).code === 404) return null
    throw err
  }
}

/** Remove a stored file. Best effort: the expense no longer points at it, so never throws. */
export async function deleteReceiptFile(
  orgId: string,
  expenseId: string,
  receiptId: string | undefined
): Promise<void> {
  if (!receiptId) return
  try {
    const bucket = await getStorageBucket()
    await bucket.file(receiptKey(orgId, expenseId, receiptId)).delete({ ignoreNotFound: true })
  } catch (err) {
    console.error('[Expenses] Could not remove a receipt file:', err)
  }
}

/** A download name that is safe in a header, with the real name for browsers that read it. */
export function contentDisposition(kind: 'inline' | 'attachment', name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/[\\"]/g, '_')
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`
}
