/**
 * Blocking an account: the platform admin's answer to spam, fake sign-ups and the team's own
 * leftovers. A blocked account cannot sign in or refresh its session (Firebase Auth
 * `disabled`), and is left out of the metrics; nothing it owns is deleted, so unblocking
 * gives it back exactly as it was.
 *
 * Pure rules here; the routes read and write Auth and Firestore.
 */
import type { UserRecord } from 'firebase-admin/auth'

/** Every block and unblock, newest last: who, when and why. Server-only (see firestore.rules). */
export const ACCOUNT_ACTIONS_COLLECTION = 'platformAccountActions'

export const MAX_RESULTS = 20
export const MIN_QUERY = 3
const MIN_REASON = 3
const MAX_REASON = 300
const UID_RE = /^[A-Za-z0-9_-]{1,128}$/

export interface AccountSummary {
  uid: string
  email: string | null
  phone: string | null
  name: string | null
  provider: string
  createdAt: string | null
  lastActiveAt: string | null
  blocked: boolean
  admin: boolean
  /** Organizations this account created or claimed: blocking it locks their owner out. */
  ownedOrgs: number
}

export interface BlockedAccount extends AccountSummary {
  reason: string | null
  blockedAt: string | null
  blockedBy: string | null
}

export const isUid = (value: unknown): value is string =>
  typeof value === 'string' && UID_RE.test(value)

export function isAdminUser(user: UserRecord, platformRole?: unknown): boolean {
  const claims = user.customClaims ?? {}
  return (
    claims.platform_admin === true ||
    claims.superAdmin === true ||
    platformRole === 'platform_admin'
  )
}

const iso = (value: string | undefined): string | null => {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function providerOf(user: UserRecord): string {
  const ids = user.providerData.map((p) => p.providerId)
  if (ids.includes('apple.com')) return 'apple'
  if (ids.includes('google.com')) return 'google'
  if (ids.includes('phone')) return 'phone'
  if (ids.includes('password')) return 'password'
  return 'other'
}

export function summarize(
  user: UserRecord,
  extra: { admin: boolean; ownedOrgs: number }
): AccountSummary {
  const times = [user.metadata.lastRefreshTime, user.metadata.lastSignInTime]
    .map((t) => iso(t ?? undefined))
    .filter((t): t is string => !!t)
    .sort()
  return {
    uid: user.uid,
    email: user.email ?? null,
    phone: user.phoneNumber ?? null,
    name: user.displayName ?? null,
    provider: providerOf(user),
    createdAt: iso(user.metadata.creationTime),
    lastActiveAt: times.at(-1) ?? null,
    blocked: user.disabled,
    ...extra,
  }
}

/** What the admin typed, made comparable: lower case, and a phone without spaces or dashes. */
export function normalizeQuery(q: unknown): string | null {
  if (typeof q !== 'string') return null
  const value = q.trim().toLowerCase()
  if (value.length < MIN_QUERY || value.length > 200) return null
  return /^[+\d][\d\s()-]*$/.test(value) ? value.replace(/[\s()-]/g, '') : value
}

/** A part of the email, phone or name, or the whole uid. */
export function matchesQuery(user: UserRecord, query: string): boolean {
  if (user.uid.toLowerCase() === query) return true
  return [user.email, user.phoneNumber, user.displayName].some(
    (v) => !!v && v.toLowerCase().includes(query)
  )
}

export function parseReason(body: unknown): string | null {
  const reason = (body as { reason?: unknown } | null)?.reason
  if (typeof reason !== 'string') return null
  const value = reason.trim().replace(/\s+/g, ' ')
  return value.length >= MIN_REASON && value.length <= MAX_REASON ? value : null
}

/** Why this account must not be blocked by this admin, or null when it may. */
export function blockRefusal(
  actorUid: string,
  target: { uid: string; admin: boolean }
): { code: string; error: string } | null {
  if (target.uid === actorUid) {
    return { code: 'SELF', error: 'Нельзя заблокировать свой аккаунт' }
  }
  if (target.admin) {
    return {
      code: 'ADMIN',
      error: 'Это админ платформы: сначала снимите с него права админа',
    }
  }
  return null
}
