import { getFirestore } from '../../infrastructure/database/firebase.js'

/**
 * Early Access Mode — free access that is independent of any subscription.
 *
 * Why: while Nuroo is signing up its first organizations, requiring payment
 * (or locking a workspace once a 30-day trial ends) works against the goal.
 * Real subscriptions and the payment flow stay exactly as they are; this only
 * decides whether an organization WITHOUT an active paid subscription still
 * gets full access.
 *
 * Two independent switches (either one is enough):
 *   - platform-wide:  system/appConfig.earlyAccess      { enabled, endsAt }
 *   - per organization: organizations/{id}.earlyAccess  { enabled, endsAt, … }
 *
 * The platform is FREE BY DEFAULT: with no platform setting at all, every
 * organization has full access, so a missing or unreadable flag can never put
 * the paywall back in front of a pilot customer. Charging starts only when
 * someone says so, explicitly:
 *   - system/appConfig.earlyAccess.enabled = false   (turns the free period off), or
 *   - the environment variable PLATFORM_FREE_ACCESS=false (same, per deployment).
 * An explicit platform setting always wins over the default.
 *
 * `endsAt` empty = no end date. A date in the past = the period is over.
 *
 * Never granted here: an organization an admin has deliberately suspended
 * (billing.status === 'suspended') — a suspension always wins.
 */

export type EarlyAccessScope = 'org' | 'platform'

export interface EarlyAccess {
  active: boolean
  scope: EarlyAccessScope | null
  /** null = no end date */
  endsAt: Date | null
}

const INACTIVE: EarlyAccess = { active: false, scope: null, endsAt: null }

const PLATFORM_CACHE_TTL_MS = 30_000
let platformCache: { at: number; raw: unknown } | null = null

/** Forget the cached platform setting (call after it is changed). */
export function invalidateEarlyAccessCache(): void {
  platformCache = null
}

type DateLike = { toDate?: () => Date } | Date | string | number | null | undefined

function toDate(value: DateLike): Date | null | 'invalid' {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'invalid' : value
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    const date = value.toDate()
    return Number.isNaN(date.getTime()) ? 'invalid' : date
  }
  const date = new Date(value as string | number)
  return Number.isNaN(date.getTime()) ? 'invalid' : date
}

/** One switch -> active or not, and until when. */
export function evaluateEarlyAccess(
  raw: { enabled?: unknown; endsAt?: DateLike } | null | undefined,
  now: Date = new Date()
): { active: boolean; endsAt: Date | null } {
  if (!raw || raw.enabled !== true) return { active: false, endsAt: null }

  const endsAt = toDate(raw.endsAt)
  // An end date that cannot be read must not silently grant free access forever.
  if (endsAt === 'invalid') return { active: false, endsAt: null }
  if (endsAt === null) return { active: true, endsAt: null }
  return { active: now.getTime() < endsAt.getTime(), endsAt }
}

/** Is the platform free when nothing says otherwise? On, unless PLATFORM_FREE_ACCESS=false. */
export function platformFreeByDefault(): boolean {
  return process.env.PLATFORM_FREE_ACCESS?.trim().toLowerCase() !== 'false'
}

/**
 * The platform-wide switch: an explicit, readable setting decides; anything
 * else (nothing set, malformed, unreadable end date) falls back to the default.
 */
export function evaluatePlatformAccess(
  raw: { enabled?: unknown; endsAt?: DateLike } | null | undefined,
  now: Date = new Date(),
  freeByDefault: boolean = platformFreeByDefault()
): { active: boolean; endsAt: Date | null } {
  if (raw && typeof raw === 'object' && typeof raw.enabled === 'boolean') {
    if (!raw.enabled) return { active: false, endsAt: null }
    if (toDate(raw.endsAt) !== 'invalid') return evaluateEarlyAccess(raw, now)
  }
  return freeByDefault ? { active: true, endsAt: null } : { active: false, endsAt: null }
}

async function readPlatformSetting(): Promise<unknown> {
  const now = Date.now()
  if (platformCache && now - platformCache.at < PLATFORM_CACHE_TTL_MS) return platformCache.raw

  let raw: unknown = null
  try {
    const snap = await getFirestore().doc('system/appConfig').get()
    raw = snap.exists ? (snap.data()?.earlyAccess ?? null) : null
  } catch {
    // If the setting cannot be read, fall back to the default — never flip a
    // pilot customer to a paywall because of a hiccup.
    raw = null
  }
  platformCache = { at: now, raw }
  return raw
}

/** The platform-wide switch on its own (used by the reminder job). */
export async function getPlatformEarlyAccess(): Promise<{ active: boolean; endsAt: Date | null }> {
  return evaluatePlatformAccess(
    (await readPlatformSetting()) as { enabled?: unknown; endsAt?: DateLike } | null
  )
}

/**
 * Does this organization currently have early access (and from which switch)?
 * Pass `orgData` when the organization document was already loaded.
 */
export async function getEarlyAccess(
  orgId: string,
  orgData?: FirebaseFirestore.DocumentData | null
): Promise<EarlyAccess> {
  const org =
    orgData !== undefined
      ? orgData
      : ((await getFirestore().doc(`organizations/${orgId}`).get()).data() ?? null)
  if (!org) return INACTIVE

  // A deliberate suspension (abuse, chargeback, …) is not overridden.
  if (org.billing?.status === 'suspended') return INACTIVE

  const now = new Date()
  const orgResult = evaluateEarlyAccess(org.earlyAccess, now)
  const platformResult = evaluatePlatformAccess(
    (await readPlatformSetting()) as { enabled?: unknown; endsAt?: DateLike } | null,
    now
  )

  const candidates: Array<{ scope: EarlyAccessScope; endsAt: Date | null }> = []
  if (orgResult.active) candidates.push({ scope: 'org', endsAt: orgResult.endsAt })
  if (platformResult.active) candidates.push({ scope: 'platform', endsAt: platformResult.endsAt })
  if (candidates.length === 0) return INACTIVE

  // Report the switch that lasts longest (no end date beats any date).
  candidates.sort((a, b) => {
    if (a.endsAt === null && b.endsAt === null) return 0
    if (a.endsAt === null) return -1
    if (b.endsAt === null) return 1
    return b.endsAt.getTime() - a.endsAt.getTime()
  })
  return { active: true, scope: candidates[0].scope, endsAt: candidates[0].endsAt }
}
