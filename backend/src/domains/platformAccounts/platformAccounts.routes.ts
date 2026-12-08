/**
 * Platform admin: find an account, block it, unblock it (see accounts.ts).
 *
 *   GET  /admin/accounts?q=            search by a part of the email, phone or name, or the uid
 *   GET  /admin/accounts/blocked       every blocked account, with why and when
 *   POST /admin/accounts/:uid/block    { reason }   sign-in off, sessions revoked, out of metrics
 *   POST /admin/accounts/:uid/unblock  { reason? }  back as it was
 *
 * A session already open keeps working until its token expires (at most an hour): Firebase
 * refuses to renew it once the account is disabled.
 */
import type { Auth, UserRecord } from 'firebase-admin/auth'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'

import { requirePlatformAdmin } from '../../infrastructure/auth/rbac.js'
import { getAuth, getFirestore } from '../../infrastructure/database/firebase.js'
import { clearMetricsCache } from '../platformMetrics/platformMetrics.routes.js'
import {
  ACCOUNT_ACTIONS_COLLECTION,
  MAX_RESULTS,
  blockRefusal,
  isAdminUser,
  isUid,
  matchesQuery,
  normalizeQuery,
  parseReason,
  summarize,
  type AccountSummary,
  type BlockedAccount,
} from './accounts.js'

const RATE_READ = { max: 30, timeWindow: '1 minute' }
const RATE_WRITE = { max: 30, timeWindow: '1 minute' }
const MAX_USERS = 100_000

const actorOf = (request: FastifyRequest) => request.user?.uid ?? 'platform-admin-key'

/** Every account in Auth that passes `keep`, 1000 at a time. */
async function findUsers(auth: Auth, keep: (u: UserRecord) => boolean): Promise<UserRecord[]> {
  const found: UserRecord[] = []
  let seen = 0
  let pageToken: string | undefined
  do {
    const page = await auth.listUsers(1000, pageToken)
    seen += page.users.length
    found.push(...page.users.filter(keep))
    pageToken = page.pageToken
  } while (pageToken && seen < MAX_USERS)
  return found
}

/** Admin flags and owned organizations, to show next to each account. */
async function summaries(db: Firestore, users: UserRecord[]): Promise<AccountSummary[]> {
  if (users.length === 0) return []
  const [profiles, orgSnap] = await Promise.all([
    db.getAll(...users.map((u) => db.doc(`users/${u.uid}`)), { fieldMask: ['platformRole'] }),
    db.collection('organizations').select('createdBy', 'claimedBy').get(),
  ])
  const owned = new Map<string, number>()
  for (const d of orgSnap.docs) {
    const owners = new Set([d.data().createdBy, d.data().claimedBy].filter(Boolean))
    for (const uid of owners) owned.set(String(uid), (owned.get(String(uid)) ?? 0) + 1)
  }
  return users.map((u, i) =>
    summarize(u, {
      admin: isAdminUser(u, profiles[i]?.data()?.platformRole),
      ownedOrgs: owned.get(u.uid) ?? 0,
    })
  )
}

const timeOf = (value: unknown): string | null => {
  const d = (value as { toDate?: () => Date } | null)?.toDate?.()
  return d ? d.toISOString() : null
}

export const platformAccountsRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Querystring: { q?: string } }>(
    '/admin/accounts',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: { tags: ['System'], summary: 'Find accounts (platform admin only)' },
    },
    async (request, reply) => {
      const query = normalizeQuery(request.query.q)
      if (!query) {
        return reply.code(400).send({ error: 'Введите хотя бы 3 символа', code: 'QUERY_TOO_SHORT' })
      }
      const matches = await findUsers(getAuth(), (u) => matchesQuery(u, query))
      const accounts = await summaries(getFirestore(), matches.slice(0, MAX_RESULTS))
      return { accounts, more: matches.length > MAX_RESULTS }
    }
  )

  fastify.get(
    '/admin/accounts/blocked',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_READ },
      schema: { tags: ['System'], summary: 'Blocked accounts (platform admin only)' },
    },
    async () => {
      const db = getFirestore()
      const blocked = await findUsers(getAuth(), (u) => u.disabled)
      const [accounts, actions] = await Promise.all([
        summaries(db, blocked),
        Promise.all(
          blocked.map((u) =>
            db
              .collection(ACCOUNT_ACTIONS_COLLECTION)
              .where('uid', '==', u.uid)
              .select('action', 'reason', 'by', 'at')
              .get()
          )
        ),
      ])
      const result: BlockedAccount[] = accounts.map((a, i) => {
        const last = actions[i].docs
          .map((d) => d.data())
          .filter((d) => d.action === 'blocked')
          .sort((x, y) => (timeOf(x.at) ?? '').localeCompare(timeOf(y.at) ?? ''))
          .at(-1)
        return {
          ...a,
          reason: typeof last?.reason === 'string' ? last.reason : null,
          blockedAt: timeOf(last?.at),
          blockedBy: typeof last?.by === 'string' ? last.by : null,
        }
      })
      result.sort((x, y) => (y.blockedAt ?? '').localeCompare(x.blockedAt ?? ''))
      return { accounts: result }
    }
  )

  fastify.post<{ Params: { uid: string } }>(
    '/admin/accounts/:uid/block',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_WRITE },
      schema: { tags: ['System'], summary: 'Block an account (platform admin only)' },
    },
    async (request, reply) => {
      const { uid } = request.params
      const reason = parseReason(request.body)
      if (!isUid(uid))
        return reply.code(404).send({ error: 'Аккаунт не найден', code: 'NOT_FOUND' })
      if (!reason) {
        return reply
          .code(400)
          .send({ error: 'Напишите причину, от 3 до 300 символов', code: 'REASON_REQUIRED' })
      }
      const auth = getAuth()
      const db = getFirestore()
      const user = await auth.getUser(uid).catch(() => null)
      if (!user) return reply.code(404).send({ error: 'Аккаунт не найден', code: 'NOT_FOUND' })
      const [account] = await summaries(db, [user])
      const refusal = blockRefusal(actorOf(request), account)
      if (refusal) return reply.code(409).send(refusal)

      if (!user.disabled) {
        await auth.updateUser(uid, { disabled: true })
        await auth.revokeRefreshTokens(uid)
        await db.collection(ACCOUNT_ACTIONS_COLLECTION).add({
          uid,
          email: user.email ?? null,
          action: 'blocked',
          reason,
          by: actorOf(request),
          at: FieldValue.serverTimestamp(),
        })
        clearMetricsCache()
      }
      return { ...account, blocked: true }
    }
  )

  fastify.post<{ Params: { uid: string } }>(
    '/admin/accounts/:uid/unblock',
    {
      preHandler: requirePlatformAdmin,
      config: { rateLimit: RATE_WRITE },
      schema: { tags: ['System'], summary: 'Unblock an account (platform admin only)' },
    },
    async (request, reply) => {
      const { uid } = request.params
      if (!isUid(uid))
        return reply.code(404).send({ error: 'Аккаунт не найден', code: 'NOT_FOUND' })
      const auth = getAuth()
      const db = getFirestore()
      const user = await auth.getUser(uid).catch(() => null)
      if (!user) return reply.code(404).send({ error: 'Аккаунт не найден', code: 'NOT_FOUND' })

      if (user.disabled) {
        await auth.updateUser(uid, { disabled: false })
        await db.collection(ACCOUNT_ACTIONS_COLLECTION).add({
          uid,
          email: user.email ?? null,
          action: 'unblocked',
          reason: parseReason(request.body),
          by: actorOf(request),
          at: FieldValue.serverTimestamp(),
        })
        clearMetricsCache()
      }
      const [account] = await summaries(db, [user])
      return { ...account, blocked: false }
    }
  )
}
