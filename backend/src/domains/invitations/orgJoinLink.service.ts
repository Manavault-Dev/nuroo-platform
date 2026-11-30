import { randomInt } from 'crypto'

/**
 * Pure rules for the organization-wide parent join link: one link that a
 * specialist drops into the parents' WhatsApp group. A parent opens it, types
 * their child's name and date of birth, and is connected.
 *
 * `decideJoin` is the heart of it — it decides whether the parent is linked to a
 * child the organization already added, gets a new child record, or has to wait
 * for a person to look at the request. No I/O here, so every rule is unit-tested.
 */

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 10

/** Unguessable, no look-alike characters (0/O, 1/I), easy to read out loud. */
export function generateJoinCode(): string {
  let code = ''
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return code
}

export function normalizeJoinCode(code: string): string {
  return code.trim().toUpperCase()
}

export function buildJoinLinkUrl(code: string): string {
  return `https://usenuroo.com/join/org/${code}`
}

// ── Names ────────────────────────────────────────────────────────────────────

/** Lowercase letters/digits, ё→е, split into words: "Иванов  Ёжик" → ["иванов","ежик"]. */
export function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/ё/g, 'е')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

const isSubset = (small: string[], big: string[]) => small.every((t) => big.includes(t))

/** One name's words all appear in the other ("Айдана" fits "Айдана Бекова"); order is irrelevant. */
export function namesCompatible(a: string, b: string): boolean {
  const ta = nameTokens(a)
  const tb = nameTokens(b)
  if (ta.length === 0 || tb.length === 0) return false
  return isSubset(ta, tb) || isSubset(tb, ta)
}

/** Exactly the same words, in any order. */
export function sameNameWords(a: string, b: string): boolean {
  const ta = nameTokens(a)
  const tb = nameTokens(b)
  return ta.length > 0 && ta.length === tb.length && isSubset(ta, tb)
}

// ── Dates of birth ───────────────────────────────────────────────────────────

const isRealDate = (y: number, m: number, d: number) => {
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** Accepts 2018-05-04, 04.05.2018 and 04/05/2018; anything else (or an impossible date) is null. */
export function normalizeDob(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim()
  let y: number, m: number, d: number
  let match = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (match) {
    ;[y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  } else if ((match = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/))) {
    ;[d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])]
  } else {
    return null
  }
  if (!isRealDate(y, m, d)) return null
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** A child's date of birth a parent can plausibly type: not in the future, not 25+ years ago. */
export function isPlausibleChildDob(iso: string, now: Date = new Date()): boolean {
  const dob = normalizeDob(iso)
  if (!dob) return false
  const [y, m, d] = dob.split('-').map(Number)
  const time = Date.UTC(y, m - 1, d)
  const oldest = Date.UTC(now.getUTCFullYear() - 25, now.getUTCMonth(), now.getUTCDate())
  return time <= now.getTime() && time >= oldest
}

// ── The decision ─────────────────────────────────────────────────────────────

export interface RosterChild {
  id: string
  name: string
  /** ISO date or null when the organization did not record one. */
  dateOfBirth: string | null
  /** A parent is already connected to this child. */
  connected: boolean
}

export interface JoinInput {
  firstName: string
  lastName?: string
  /** ISO date, already validated. */
  dateOfBirth: string
}

export type JoinRequestReason =
  /** The organization asked to confirm every parent by hand. */
  | 'approval_required'
  /** More than one child could be this one — a person must pick. */
  | 'ambiguous_match'
  /** A child with this name and date of birth already has a parent (maybe the other parent). */
  | 'already_connected'
  /** The organization's plan has no room for another child. */
  | 'limit_reached'

export type JoinDecision =
  | { action: 'link'; childId: string; fillDateOfBirth: boolean }
  | { action: 'create' }
  | { action: 'request'; reason: JoinRequestReason; suggestedChildId: string | null }

export function fullChildName(input: { firstName: string; lastName?: string }): string {
  return [input.firstName.trim(), input.lastName?.trim()].filter(Boolean).join(' ')
}

/**
 * Decides what a parent's typed-in child means for this organization.
 *
 * A child the organization already added, with no parent yet, is linked only when
 * it is clearly the same one:
 *   - name fits AND date of birth is equal (strong), or
 *   - the organization recorded no date of birth and the name is exactly the same
 *     (weak) — and, in both cases, only if exactly one child fits.
 * Anything unclear goes to a person instead of guessing.
 */
export function decideJoin(
  roster: RosterChild[],
  input: JoinInput,
  requireApproval: boolean
): JoinDecision {
  const name = fullChildName(input)
  const compatible = roster.filter((c) => namesCompatible(c.name, name))
  const free = compatible.filter((c) => !c.connected)

  const strong = free.filter((c) => c.dateOfBirth === input.dateOfBirth)
  const weak = free.filter((c) => !c.dateOfBirth && sameNameWords(c.name, name))

  let match: RosterChild | null = null
  let ambiguous = false
  if (strong.length === 1) match = strong[0]
  else if (strong.length > 1) ambiguous = true
  else if (weak.length === 1) match = weak[0]
  else if (weak.length > 1) ambiguous = true

  if (ambiguous) {
    return { action: 'request', reason: 'ambiguous_match', suggestedChildId: null }
  }

  const sameChildAlreadyConnected = compatible.some(
    (c) => c.connected && c.dateOfBirth === input.dateOfBirth
  )
  if (!match && sameChildAlreadyConnected) {
    return { action: 'request', reason: 'already_connected', suggestedChildId: null }
  }

  if (requireApproval) {
    return { action: 'request', reason: 'approval_required', suggestedChildId: match?.id ?? null }
  }

  if (match) return { action: 'link', childId: match.id, fillDateOfBirth: !match.dateOfBirth }
  return { action: 'create' }
}
