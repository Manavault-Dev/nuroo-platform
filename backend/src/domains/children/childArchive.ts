/**
 * The archive of an organization's children: those who graduated, stopped coming or moved to
 * another centre. Nothing is deleted. An archived child leaves the roster, the attendance, the
 * groups and the billing (`assigned: false`, like every roster query expects), keeps the whole
 * history, and comes back with one click.
 *
 * Kept on the organization's child document as `archived`:
 *   { reason, leftOn, note, at, by, groups, parentUserId }
 * `groups` and `parentUserId` are what restoring puts back.
 *
 * Children taken off the roster before the archive existed (`removedAt`) and children whose
 * parent left (`disconnectedAt`) are shown in the archive too, with what is known about them.
 *
 * Pure rules here; childArchive.service.ts reads and writes.
 */
import { z } from 'zod'

export const ARCHIVE_REASONS = ['graduated', 'stopped', 'transferred', 'other'] as const
export type ArchiveReason = (typeof ARCHIVE_REASONS)[number]
/** What the archive shows: a reason given, or what is known of an older removal. */
export type ShownReason = ArchiveReason | 'unknown' | 'parent_left'

const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

/**
 * A group the child was in when archived: restoring puts the child back. Children archived
 * before groups kept children also carry how they were listed (`listed`, `parentUid`); it no
 * longer matters, the child goes back on the group's roster either way.
 */
export interface GroupLink {
  specialistId: string
  groupId: string
  listed?: boolean
  parentUid?: string | null
}

export interface ArchiveInput {
  reason: ArchiveReason
  /** the last day the child came */
  leftOn: string
  note: string | null
}

export const archiveInputSchema = z
  .object({
    reason: z.enum(ARCHIVE_REASONS),
    leftOn: z.string().regex(DAY_RE),
    note: z.string().trim().max(500).nullish(),
  })
  .strict()

/** The request, checked: a known reason and a real day that has come. */
export function parseArchiveInput(
  body: unknown,
  today: string
): { ok: true; value: ArchiveInput } | { ok: false; error: string; code: string } {
  const parsed = archiveInputSchema.safeParse(body)
  if (!parsed.success) {
    return { ok: false, error: 'Укажите причину и дату ухода', code: 'INVALID_ARCHIVE' }
  }
  const { reason, leftOn, note } = parsed.data
  const d = new Date(`${leftOn}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== leftOn) {
    return { ok: false, error: 'Такой даты нет', code: 'INVALID_DATE' }
  }
  if (leftOn > today) {
    return { ok: false, error: 'Дата ухода не может быть в будущем', code: 'FUTURE_DATE' }
  }
  return { ok: true, value: { reason, leftOn, note: note || null } }
}

const dayOf = (value: unknown): string | null => {
  const d =
    (value as { toDate?: () => Date } | null)?.toDate?.() ??
    (value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null)
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null
}
const isoOf = (value: unknown): string | null => {
  const d = (value as { toDate?: () => Date } | null)?.toDate?.() ?? null
  return d ? d.toISOString() : null
}

export interface ArchiveState {
  reason: ShownReason
  leftOn: string | null
  note: string | null
  archivedAt: string | null
  archivedBy: string | null
}

/** Why and when the child left, or null for a child on the roster. */
export function archiveStateOf(data: Record<string, unknown> | undefined): ArchiveState | null {
  if (!data || data.assigned !== false) return null
  const archived = data.archived as Record<string, unknown> | undefined
  if (archived) {
    return {
      reason: (ARCHIVE_REASONS as readonly string[]).includes(String(archived.reason))
        ? (archived.reason as ArchiveReason)
        : 'other',
      leftOn: typeof archived.leftOn === 'string' ? archived.leftOn : null,
      note: typeof archived.note === 'string' ? archived.note : null,
      archivedAt: isoOf(archived.at),
      archivedBy: typeof archived.by === 'string' ? archived.by : null,
    }
  }
  const removed = data.removedAt ?? null
  const disconnected = data.disconnectedAt ?? null
  return {
    reason: removed || !disconnected ? 'unknown' : 'parent_left',
    leftOn: dayOf(removed ?? disconnected),
    note: null,
    archivedAt: isoOf(removed ?? disconnected),
    archivedBy: removed && typeof data.removedBy === 'string' ? data.removedBy : null,
  }
}

/**
 * Put away by the organization (now or before the archive existed): an invitation or a join
 * link must not bring the child back — only an administrator restores. A child whose parent
 * left is not: connecting a parent to it is how it comes back.
 */
export const isStaffArchived = (data: Record<string, unknown> | undefined): boolean =>
  !!data && data.assigned === false && (!!data.archived || !!data.removedAt)

/** The parent restoring reconnects: the one the child had, unless that parent left on their own. */
export function parentToRestore(data: Record<string, unknown>): string | null {
  const archived = data.archived as { parentUserId?: unknown } | undefined
  if (archived) return typeof archived.parentUserId === 'string' ? archived.parentUserId : null
  if (data.removedAt && typeof data.previousParentUserId === 'string') {
    return data.previousParentUserId
  }
  return null
}

export interface ChargeLike {
  id: string
  status: string
  amount: number
  paidAmount?: number
}

const OPEN = new Set(['pending', 'upcoming', 'overdue'])

/**
 * The monthly charges to take back: the plan's charges for the months after the one the child
 * left in, that nothing has been paid on. The month the child left in stays charged, and so does
 * anything with a payment on it: those are for the centre to settle.
 */
export function chargesAfterLeaving(
  charges: ChargeLike[],
  childId: string,
  leftOn: string
): ChargeLike[] {
  const lastMonth = leftOn.slice(0, 7)
  const prefix = `fee_${childId}_`
  return charges.filter(
    (c) =>
      c.id.startsWith(prefix) &&
      c.id.slice(prefix.length) > lastMonth &&
      OPEN.has(c.status) &&
      !(c.paidAmount && c.paidAmount > 0)
  )
}

/** On return, the plan charges from the month the child came back: the months away are not owed. */
export function planStartOnReturn(from: string, currentMonth: string): string {
  return from > currentMonth ? from : currentMonth
}
