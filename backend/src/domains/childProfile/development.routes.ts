/**
 * A child's development: diagnostics that specialists make, and a journal of successes and
 * events. Both belong to one child and are kept under it. A staff member who may see the child
 * may add; the author (or an administrator) may change or remove what was written.
 * Whether a parent sees an entry is only a flag for now: it is kept, nothing reads it yet.
 */
import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { writeAudit } from '../../infrastructure/audit/audit.js'
import { errorSchema, readBody, WRITE_RATE_LIMIT } from '../expenses/expenseHttp.js'
import { todayInOrgTime } from '../payments/invoiceReport.js'
import { authorNameOf, childAccess, childParams, itemParams } from './profileAccess.js'
import {
  diagnosticSchema,
  docToDiagnostic,
  docToJournal,
  journalSchema,
  newestFirst,
} from './profileModel.js'

const DIAGNOSTICS = (orgId: string, childId: string) =>
  `organizations/${orgId}/children/${childId}/diagnostics`
const JOURNAL = (orgId: string, childId: string) =>
  `organizations/${orgId}/children/${childId}/journal`
const MAX_ITEMS = 500

const notFound = (reply: FastifyReply) =>
  reply.code(404).send({ error: 'Not found', code: 'NOT_FOUND' })
const notYours = (reply: FastifyReply) =>
  reply.code(403).send({ error: 'Only the author or an admin can change this', code: 'NOT_AUTHOR' })
const inFuture = (reply: FastifyReply) =>
  reply.code(400).send({ error: 'The date cannot be in the future', code: 'DATE_IN_FUTURE' })

export const developmentRoutes: FastifyPluginAsync = async (fastify) => {
  const responses = {
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    404: errorSchema,
  }

  // ───────────────────────── diagnostics ─────────────────────────
  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/diagnostics',
    {
      schema: {
        tags: ['Children'],
        summary: "A child's diagnostics, newest first",
        params: childParams,
        response: responses,
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      if (!(await childAccess(request, reply, orgId, childId))) return
      const snap = await getFirestore().collection(DIAGNOSTICS(orgId, childId)).get()
      const items = snap.docs
        .map((d) => docToDiagnostic(d.id, d.data()))
        .sort(newestFirst)
        .slice(0, MAX_ITEMS)
      return { ok: true, items }
    }
  )

  fastify.post<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/diagnostics',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Record a diagnostic of a child',
        params: childParams,
        response: responses,
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      const body = readBody(diagnosticSchema, request.body, reply)
      if (!body) return
      if (body.date > todayInOrgTime()) return inFuture(reply)

      const db = getFirestore()
      const ref = db.collection(DIAGNOSTICS(orgId, childId)).doc()
      const now = new Date()
      await ref.set({
        date: body.date,
        area: body.area,
        scores: body.scores,
        conclusion: body.conclusion || null,
        recommendations: body.recommendations || null,
        visibleToParent: body.visibleToParent,
        authorId: who.member.uid,
        authorName: await authorNameOf(request, who.member.uid),
        createdAt: now,
        updatedAt: now,
      })
      writeAudit({
        db,
        orgId,
        entityType: 'child',
        entityId: childId,
        action: 'child.diagnostic_saved',
        actorId: who.member.uid,
        actorRole: who.isAdmin ? 'org_admin' : 'specialist',
        after: { diagnosticId: ref.id, area: body.area, date: body.date },
      })
      return reply.code(201).send({ ok: true, id: ref.id })
    }
  )

  fastify.put<{ Params: { orgId: string; childId: string; itemId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/diagnostics/:itemId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Change a diagnostic',
        params: itemParams,
        response: responses,
      },
    },
    async (request, reply) => {
      const { orgId, childId, itemId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      const body = readBody(diagnosticSchema, request.body, reply)
      if (!body) return
      if (body.date > todayInOrgTime()) return inFuture(reply)

      const ref = getFirestore().doc(`${DIAGNOSTICS(orgId, childId)}/${itemId}`)
      const snap = await ref.get()
      if (!snap.exists) return notFound(reply)
      if (!who.isAdmin && snap.data()?.authorId !== who.member.uid) return notYours(reply)
      // set, not merge: a score taken away must go
      await ref.set({
        ...snap.data(),
        date: body.date,
        area: body.area,
        scores: body.scores,
        conclusion: body.conclusion || null,
        recommendations: body.recommendations || null,
        visibleToParent: body.visibleToParent,
        updatedAt: new Date(),
      })
      return { ok: true }
    }
  )

  fastify.delete<{ Params: { orgId: string; childId: string; itemId: string } }>(
    '/orgs/:orgId/children/:childId/diagnostics/:itemId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Remove a diagnostic',
        params: itemParams,
        response: responses,
      },
    },
    async (request, reply) => {
      const { orgId, childId, itemId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      const db = getFirestore()
      const ref = db.doc(`${DIAGNOSTICS(orgId, childId)}/${itemId}`)
      const snap = await ref.get()
      if (!snap.exists) return notFound(reply)
      if (!who.isAdmin && snap.data()?.authorId !== who.member.uid) return notYours(reply)
      await ref.delete()
      writeAudit({
        db,
        orgId,
        entityType: 'child',
        entityId: childId,
        action: 'child.diagnostic_deleted',
        actorId: who.member.uid,
        actorRole: who.isAdmin ? 'org_admin' : 'specialist',
        before: { diagnosticId: itemId, area: snap.data()?.area, date: snap.data()?.date },
      })
      return { ok: true }
    }
  )

  // ───────────────────────── journal ─────────────────────────
  fastify.get<{ Params: { orgId: string; childId: string } }>(
    '/orgs/:orgId/children/:childId/journal',
    {
      schema: {
        tags: ['Children'],
        summary: "A child's journal of successes and events, newest first",
        params: childParams,
        response: responses,
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      if (!(await childAccess(request, reply, orgId, childId))) return
      const snap = await getFirestore().collection(JOURNAL(orgId, childId)).get()
      const items = snap.docs
        .map((d) => docToJournal(d.id, d.data()))
        .sort(newestFirst)
        .slice(0, MAX_ITEMS)
      return { ok: true, items }
    }
  )

  fastify.post<{ Params: { orgId: string; childId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/journal',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: "Add a success or an event to a child's journal",
        params: childParams,
        response: responses,
      },
    },
    async (request, reply) => {
      const { orgId, childId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      const body = readBody(journalSchema, request.body, reply)
      if (!body) return
      if (body.date > todayInOrgTime()) return inFuture(reply)

      const ref = getFirestore().collection(JOURNAL(orgId, childId)).doc()
      const now = new Date()
      await ref.set({
        type: body.type,
        date: body.date,
        title: body.title,
        text: body.text || null,
        kind: body.type === 'event' ? (body.kind ?? 'other') : null,
        visibleToParent: body.visibleToParent,
        authorId: who.member.uid,
        authorName: await authorNameOf(request, who.member.uid),
        createdAt: now,
        updatedAt: now,
      })
      return reply.code(201).send({ ok: true, id: ref.id })
    }
  )

  fastify.put<{ Params: { orgId: string; childId: string; itemId: string }; Body: unknown }>(
    '/orgs/:orgId/children/:childId/journal/:itemId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Change a journal entry',
        params: itemParams,
        response: responses,
      },
    },
    async (request, reply) => {
      const { orgId, childId, itemId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      const body = readBody(journalSchema, request.body, reply)
      if (!body) return
      if (body.date > todayInOrgTime()) return inFuture(reply)

      const ref = getFirestore().doc(`${JOURNAL(orgId, childId)}/${itemId}`)
      const snap = await ref.get()
      if (!snap.exists) return notFound(reply)
      if (!who.isAdmin && snap.data()?.authorId !== who.member.uid) return notYours(reply)
      await ref.set({
        ...snap.data(),
        type: body.type,
        date: body.date,
        title: body.title,
        text: body.text || null,
        kind: body.type === 'event' ? (body.kind ?? 'other') : null,
        visibleToParent: body.visibleToParent,
        updatedAt: new Date(),
      })
      return { ok: true }
    }
  )

  fastify.delete<{ Params: { orgId: string; childId: string; itemId: string } }>(
    '/orgs/:orgId/children/:childId/journal/:itemId',
    {
      config: WRITE_RATE_LIMIT,
      schema: {
        tags: ['Children'],
        summary: 'Remove a journal entry',
        params: itemParams,
        response: responses,
      },
    },
    async (request, reply) => {
      const { orgId, childId, itemId } = request.params
      const who = await childAccess(request, reply, orgId, childId)
      if (!who) return
      const ref = getFirestore().doc(`${JOURNAL(orgId, childId)}/${itemId}`)
      const snap = await ref.get()
      if (!snap.exists) return notFound(reply)
      if (!who.isAdmin && snap.data()?.authorId !== who.member.uid) return notYours(reply)
      await ref.delete()
      return { ok: true }
    }
  )
}
