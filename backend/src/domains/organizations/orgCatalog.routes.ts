import { randomInt } from 'crypto'
import type { FastifyPluginAsync } from 'fastify'
import admin from 'firebase-admin'
import type { Firestore } from 'firebase-admin/firestore'
import { z } from 'zod'

import { writeAudit } from '../../infrastructure/audit/audit.js'
import { requirePlatformAdmin } from '../../infrastructure/auth/rbac.js'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { geocodeAddress } from '../../infrastructure/geocoding/googleGeocoding.service.js'
import {
  imageSourceSchema,
  importOrgSchema,
  invalidatePublicOrgsCache,
  parseDataImageUrl,
  safeHttpUrlSchema,
  uploadOrgMarketplaceImage,
} from './orgs.routes.js'
import { OWNERSHIP_TRANSFER_TYPE, TRANSFER_CODE_TTL_DAYS } from './orgTransfer.service.js'

/**
 * Platform-admin catalog of marketplace listings that have no owner yet
 * (status 'unclaimed'). Lets Nuroo staff fill the marketplace quickly from one
 * account — no per-organization account is created — and later hand a listing
 * over to its real owner with a one-time transfer code.
 */

const RATE_CATALOG = { max: 60, timeWindow: '1 minute' }
const RATE_BULK = { max: 10, timeWindow: '1 minute' }
const MAX_BULK_ROWS = 100
const GEOCODE_CONCURRENCY = 5
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const phoneSchema = z
  .string()
  .trim()
  .max(50)
  .regex(/^[+\d\s\-().]*$/, 'Invalid phone format')

const bulkImportSchema = z.object({
  rows: z.array(importOrgSchema).min(1).max(MAX_BULK_ROWS),
})

const editOrgSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(4000).optional(),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(100).optional(),
  contactPhone: phoneSchema.optional(),
  whatsappNumber: phoneSchema.optional(),
  websiteUrl: safeHttpUrlSchema(500).optional().or(z.literal('')),
  categories: z.array(z.string().trim().max(100)).max(20).optional(),
  logoUrl: imageSourceSchema.optional().or(z.literal('')),
  coverImageUrl: imageSourceSchema.optional().or(z.literal('')),
  photos: z.array(imageSourceSchema).max(8).optional(),
})

const errorSchema = {
  type: 'object',
  required: ['error'],
  properties: { error: { type: 'string' } },
} as const

/** Lowercased, letters and digits only — "Лого Мир " and "лого-мир" compare equal. */
export function normalizeForMatch(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') : ''
}

function duplicateKey(name: unknown, address: unknown): string {
  return `${normalizeForMatch(name)}|${normalizeForMatch(address)}`
}

async function uploadImageField(orgId: string, value: string, kind: 'logo' | 'cover' | 'photo') {
  const parsed = parseDataImageUrl(value)
  return parsed
    ? uploadOrgMarketplaceImage(orgId, kind, parsed.buffer, parsed.mimeType, kind)
    : value
}

async function mapInChunks<T, R>(
  items: T[],
  size: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < items.length; i += size) {
    const chunk = items.slice(i, i + size)
    out.push(...(await Promise.all(chunk.map((item, j) => fn(item, i + j)))))
  }
  return out
}

function actorOf(request: { user?: { uid: string } }): string {
  return request.user?.uid ?? 'platform_admin_key'
}

type OrgRow = z.infer<typeof importOrgSchema>

async function createUnclaimedListing(
  db: Firestore,
  row: OrgRow,
  actor: string
): Promise<{ orgId: string }> {
  const orgRef = db.collection('organizations').doc()
  const logoUrl = row.logoUrl ? await uploadImageField(orgRef.id, row.logoUrl, 'logo') : null
  const geocoded = row.address
    ? await geocodeAddress(row.address, { country: row.country ?? null, city: row.city ?? null })
    : null

  await orgRef.set({
    name: row.name,
    country: row.country ?? null,
    city: row.city ?? null,
    type: row.type ?? null,
    categories: row.categories ?? [],
    description: row.description ?? null,
    address: row.address ?? null,
    lat: geocoded?.lat ?? null,
    lng: geocoded?.lng ?? null,
    contactPhone: row.contactPhone ?? null,
    whatsappNumber: row.whatsappNumber ?? null,
    websiteUrl: row.websiteUrl ?? null,
    logoUrl,
    createdAt: admin.firestore.Timestamp.fromDate(new Date()),
    createdBy: null,
    importedBy: actor,
    sourceUrl: row.sourceUrl ?? null,
    status: 'unclaimed',
    claimedBy: null,
    claimedAt: null,
    isActive: true,
    isPublicMarketplaceEnabled: true,
  })
  return { orgId: orgRef.id }
}

export const orgCatalogRoute: FastifyPluginAsync = async (fastify) => {
  // GET /admin/orgs/unclaimed — every listing still without an owner.
  fastify.get(
    '/admin/orgs/unclaimed',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_CATALOG },
      schema: {
        tags: ['Organizations'],
        summary: 'List marketplace listings that have no owner yet (platform admin only)',
        response: { 403: errorSchema },
      },
    },
    async (_request, reply) => {
      // The global onSend hook gives authenticated GETs `private, max-age=60`,
      // so the browser would show the pre-import list for a minute after an
      // admin adds, edits or deletes a listing.
      reply.header('Cache-Control', 'no-store')
      const db = getFirestore()
      const snap = await db.collection('organizations').where('status', '==', 'unclaimed').get()
      const organizations = snap.docs.map((doc) => {
        const d = doc.data()
        return {
          orgId: doc.id,
          name: (d.name as string) ?? '',
          city: d.city ?? null,
          address: d.address ?? null,
          description: d.description ?? null,
          contactPhone: d.contactPhone ?? null,
          whatsappNumber: d.whatsappNumber ?? null,
          websiteUrl: d.websiteUrl ?? null,
          categories: Array.isArray(d.categories) ? d.categories : [],
          logoUrl: d.logoUrl ?? null,
          coverImageUrl: d.coverImageUrl ?? null,
          photos: Array.isArray(d.photos) ? d.photos : [],
          hasPin: typeof d.lat === 'number' && typeof d.lng === 'number',
          createdAt: d.createdAt?.toDate?.().toISOString?.() ?? null,
        }
      })
      return { ok: true, organizations }
    }
  )

  // POST /admin/orgs/import/bulk — up to 100 rows per call. Rows that look like
  // an existing listing (same name and address) are skipped, so re-uploading a
  // sheet is safe.
  fastify.post<{ Body: z.infer<typeof bulkImportSchema> }>(
    '/admin/orgs/import/bulk',
    {
      preHandler: requirePlatformAdmin,
      bodyLimit: 10 * 1024 * 1024,
      config: { rateLimit: RATE_BULK },
      schema: {
        tags: ['Organizations'],
        summary: 'Create many unclaimed listings at once (platform admin only)',
        response: { 400: errorSchema, 403: errorSchema },
      },
    },
    async (request, reply) => {
      const parsed = bulkImportSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid request' })
      }
      const db = getFirestore()
      const actor = actorOf(request)

      const existing = await db.collection('organizations').get()
      const seen = new Set(existing.docs.map((d) => duplicateKey(d.data().name, d.data().address)))

      const results = await mapInChunks(
        parsed.data.rows,
        GEOCODE_CONCURRENCY,
        async (row, index) => {
          const key = duplicateKey(row.name, row.address)
          if (seen.has(key)) return { index, name: row.name, status: 'duplicate' as const }
          seen.add(key)
          try {
            const { orgId } = await createUnclaimedListing(db, row, actor)
            return { index, name: row.name, status: 'created' as const, orgId }
          } catch (error: unknown) {
            seen.delete(key)
            return {
              index,
              name: row.name,
              status: 'error' as const,
              error: error instanceof Error ? error.message : 'Failed to create listing',
            }
          }
        }
      )

      const created = results.filter((r) => r.status === 'created')
      if (created.length > 0) invalidatePublicOrgsCache()
      if (created.length > 0) {
        writeAudit({
          db,
          orgId: created[0].orgId!,
          entityType: 'organization',
          entityId: created[0].orgId!,
          action: 'organization.imported',
          actorId: actor,
          actorRole: 'platform_admin',
          after: { bulk: true, created: created.length, total: results.length },
        })
      }

      return {
        ok: true,
        created: created.length,
        duplicates: results.filter((r) => r.status === 'duplicate').length,
        failed: results.filter((r) => r.status === 'error').length,
        results,
      }
    }
  )

  // Shared guard: loads a listing and refuses anything that already has an owner.
  async function loadUnclaimed(
    orgId: string,
    reply: { code: (n: number) => { send: (b: unknown) => unknown } }
  ) {
    const db = getFirestore()
    const ref = db.doc(`organizations/${orgId}`)
    const snap = await ref.get()
    if (!snap.exists) {
      reply.code(404).send({ error: 'Organization not found' })
      return null
    }
    const data = snap.data()!
    if (data.status !== 'unclaimed') {
      reply.code(409).send({ error: 'This organization already has an owner' })
      return null
    }
    return { db, ref, data }
  }

  // PATCH /admin/orgs/:orgId — edit a listing that has no owner yet.
  fastify.patch<{ Params: { orgId: string }; Body: z.infer<typeof editOrgSchema> }>(
    '/admin/orgs/:orgId',
    {
      preHandler: requirePlatformAdmin,
      bodyLimit: 15 * 1024 * 1024,
      config: { rateLimit: RATE_CATALOG },
      schema: {
        tags: ['Organizations'],
        summary: 'Edit an unclaimed listing (platform admin only)',
        response: { 400: errorSchema, 403: errorSchema, 404: errorSchema, 409: errorSchema },
      },
    },
    async (request, reply) => {
      const parsed = editOrgSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid request' })
      }
      const ctx = await loadUnclaimed(request.params.orgId, reply)
      if (!ctx) return
      const { db, ref, data } = ctx
      const body = parsed.data
      const orgId = request.params.orgId

      const update: Record<string, unknown> = {
        updatedAt: admin.firestore.Timestamp.fromDate(new Date()),
      }
      if (body.name !== undefined) update.name = body.name
      if (body.description !== undefined) update.description = body.description || null
      if (body.city !== undefined) update.city = body.city || null
      if (body.contactPhone !== undefined) update.contactPhone = body.contactPhone || null
      if (body.whatsappNumber !== undefined) update.whatsappNumber = body.whatsappNumber || null
      if (body.websiteUrl !== undefined) update.websiteUrl = body.websiteUrl || null
      if (body.categories !== undefined) update.categories = body.categories

      if (body.address !== undefined || body.city !== undefined) {
        const address = body.address !== undefined ? body.address : (data.address as string | null)
        const city = body.city !== undefined ? body.city : (data.city as string | null)
        if (body.address !== undefined) update.address = address || null
        const geocoded = address
          ? await geocodeAddress(address, {
              country: (data.country as string | null) ?? null,
              city: city ?? null,
            })
          : null
        update.lat = geocoded?.lat ?? null
        update.lng = geocoded?.lng ?? null
      }

      if (body.logoUrl !== undefined) {
        update.logoUrl = body.logoUrl ? await uploadImageField(orgId, body.logoUrl, 'logo') : null
      }
      if (body.coverImageUrl !== undefined) {
        update.coverImageUrl = body.coverImageUrl
          ? await uploadImageField(orgId, body.coverImageUrl, 'cover')
          : null
      }
      if (body.photos !== undefined) {
        update.photos = await Promise.all(
          body.photos.map((p) => uploadImageField(orgId, p, 'photo'))
        )
      }

      await ref.update(update)
      invalidatePublicOrgsCache()
      writeAudit({
        db,
        orgId,
        entityType: 'organization',
        entityId: orgId,
        action: 'organization.admin_updated',
        actorId: actorOf(request),
        actorRole: 'platform_admin',
        after: { fields: Object.keys(update).filter((k) => k !== 'updatedAt') },
      })
      return { ok: true }
    }
  )

  // DELETE /admin/orgs/:orgId — take down a listing that has no owner (e.g. on
  // the organization's request). Owned organizations are never deleted here.
  fastify.delete<{ Params: { orgId: string } }>(
    '/admin/orgs/:orgId',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_CATALOG },
      schema: {
        tags: ['Organizations'],
        summary: 'Remove an unclaimed listing (platform admin only)',
        response: { 403: errorSchema, 404: errorSchema, 409: errorSchema },
      },
    },
    async (request, reply) => {
      const ctx = await loadUnclaimed(request.params.orgId, reply)
      if (!ctx) return
      await ctx.ref.delete()
      invalidatePublicOrgsCache()
      writeAudit({
        db: ctx.db,
        orgId: request.params.orgId,
        entityType: 'organization',
        entityId: request.params.orgId,
        action: 'organization.admin_removed',
        actorId: actorOf(request),
        actorRole: 'platform_admin',
        before: { name: ctx.data.name ?? null },
      })
      return { ok: true }
    }
  )

  // POST /admin/orgs/:orgId/transfer — hand a listing to its real owner. Same
  // one-time code the owner enters in their business account; redeeming it
  // makes them admin (see completeOwnershipTransfer).
  fastify.post<{ Params: { orgId: string } }>(
    '/admin/orgs/:orgId/transfer',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_CATALOG },
      schema: {
        tags: ['Organizations'],
        summary: 'Create a one-time hand-over code for an unclaimed listing (platform admin only)',
        response: { 403: errorSchema, 404: errorSchema, 409: errorSchema, 500: errorSchema },
      },
    },
    async (request, reply) => {
      const orgId = request.params.orgId
      const ctx = await loadUnclaimed(orgId, reply)
      if (!ctx) return
      const { db } = ctx

      const previous = await db
        .collection('invites')
        .where('orgId', '==', orgId)
        .where('type', '==', OWNERSHIP_TRANSFER_TYPE)
        .where('isActive', '==', true)
        .get()
      for (const doc of previous.docs) {
        await doc.ref.update({ isActive: false, revokedAt: admin.firestore.Timestamp.now() })
      }

      let code = ''
      for (let attempt = 0; attempt < 5 && !code; attempt++) {
        let candidate = ''
        for (let i = 0; i < 8; i++)
          candidate += CODE_ALPHABET.charAt(randomInt(0, CODE_ALPHABET.length))
        if (!(await db.doc(`invites/${candidate}`).get()).exists) code = candidate
      }
      if (!code) return reply.code(500).send({ error: 'Could not generate a transfer code' })

      const expiresAt = new Date()
      expiresAt.setDate(expiresAt.getDate() + TRANSFER_CODE_TTL_DAYS)
      const actor = actorOf(request)

      await db.doc(`invites/${code}`).set({
        orgId,
        role: 'org_admin',
        type: OWNERSHIP_TRANSFER_TYPE,
        byPlatformAdmin: true,
        transferFrom: actor,
        isActive: true,
        maxUses: 1,
        usedCount: 0,
        expiresAt: admin.firestore.Timestamp.fromDate(expiresAt),
        createdBy: actor,
        createdAt: admin.firestore.Timestamp.now(),
      })

      writeAudit({
        db,
        orgId,
        entityType: 'organization',
        entityId: orgId,
        action: 'organization.transfer_created',
        actorId: actor,
        actorRole: 'platform_admin',
        after: { expiresAt: expiresAt.toISOString(), byPlatformAdmin: true },
      })

      return { ok: true, transfer: { code, expiresAt: expiresAt.toISOString() } }
    }
  )
}
