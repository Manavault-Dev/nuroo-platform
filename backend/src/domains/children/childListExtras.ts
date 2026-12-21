/**
 * What the children list adds to each child so the page can filter it without asking again:
 * the groups the child is in, and the day the child joined the centre.
 */
import type { Firestore } from 'firebase-admin/firestore'

import { loadGroups, type RawGroup } from '../finance/attendanceBoard.js'

export interface ChildGroupRef {
  id: string
  name: string
  color: string | null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** A stored date (text, Firestore timestamp or Date) as `YYYY-MM-DD`, or null when it is none. */
export function dayOfStored(value: unknown): string | null {
  if (typeof value === 'string') {
    const day = value.trim().slice(0, 10)
    if (!DAY.test(day)) return null
    return Number.isNaN(new Date(`${day}T00:00:00Z`).getTime()) ? null : day
  }
  const date =
    value && typeof (value as { toDate?: () => Date }).toDate === 'function'
      ? (value as { toDate: () => Date }).toDate()
      : value instanceof Date
        ? value
        : null
  return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null
}

/**
 * The day a child joined: the admission date the centre wrote in the profile, else the day the
 * child was added to the centre. Null when neither is known.
 */
export function enrolledOn(profileStartDate: unknown, addedAt: unknown): string | null {
  return dayOfStored(profileStartDate) ?? dayOfStored(addedAt)
}

/** Each child's groups, from the groups of the centre. A child can be in several. */
export function groupsByChild(groups: RawGroup[]): Map<string, ChildGroupRef[]> {
  const byChild = new Map<string, ChildGroupRef[]>()
  for (const g of groups) {
    for (const childId of new Set(g.childIds)) {
      const list = byChild.get(childId) ?? []
      list.push({ id: `${g.ownerId}:${g.id}`, name: g.name, color: g.color })
      byChild.set(childId, list)
    }
  }
  return byChild
}

/**
 * The groups for the list. A failure here must not take the list down: the page still shows
 * every child, just without the group filter.
 */
export async function loadChildGroups(
  db: Firestore,
  orgId: string,
  onError: (error: unknown) => void
): Promise<Map<string, ChildGroupRef[]>> {
  try {
    return groupsByChild(await loadGroups(db, orgId))
  } catch (error) {
    onError(error)
    return new Map()
  }
}
