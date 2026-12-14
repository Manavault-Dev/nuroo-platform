/**
 * A child can have several invitations over time: the one a parent used stays
 * `claimed` after that parent is disconnected, beside any newer one.
 */

/** Nobody has got access through these yet: a new link replaces them. */
export const UNFINISHED_INVITE_STATUSES = ['pending', 'pending_review']

const RANK: Record<string, number> = { pending_review: 3, pending: 2, claimed: 1 }

type Invite = Record<string, unknown>

const createdMs = (invite: Invite): number =>
  (invite.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0

/** The invitation that matters now: waiting for review, then unused, then the newest used one. */
export function currentInvite(invites: Invite[]): Invite | null {
  const [first] = [...invites].sort(
    (a, b) =>
      (RANK[String(b.status)] ?? 0) - (RANK[String(a.status)] ?? 0) || createdMs(b) - createdMs(a)
  )
  return first ?? null
}

/** The invitation entered last: the one whose details a new link repeats. */
export function newestInvite(invites: Invite[]): Invite | null {
  const [first] = [...invites].sort((a, b) => createdMs(b) - createdMs(a))
  return first ?? null
}

const DETAIL_KEYS = [
  'groupLabel',
  'expectedParentName',
  'relationship',
  'contactPhone',
  'contactEmail',
] as const

/**
 * A new link for the same invitation keeps what was entered the first time, above all
 * the phone number the parent is checked against. A value sent now wins.
 */
export function inviteDetails(
  given: Partial<Record<(typeof DETAIL_KEYS)[number], string>>,
  previous: Invite | null
) {
  return Object.fromEntries(
    DETAIL_KEYS.map((key) => [key, (given[key] ?? (previous?.[key] as string | null)) || null])
  )
}
