import type { Firestore } from 'firebase-admin/firestore'

import { pickStoredProfileName } from '../children/children.service.js'
import type { PostAudience } from './orgPosts.service.js'

/**
 * Photo consent.
 *
 * A generic acceptance of terms is NOT consent to publish a child's image. Each
 * child has its own record — organizations/{org}/children/{id}.photoConsent —
 * set by the organization's admin from the family's actual agreement, with who
 * recorded it and when.
 *
 * A photo post may only go to an audience in which EVERY child has consent. We
 * cannot know which children appear in a picture, so a group photo needs the
 * permission of the whole group (the safe reading of "all identifiable children").
 */

export interface PhotoConsentRecord {
  granted: boolean
  recordedBy: string
  recordedAt: Date
  note: string | null
}

export interface PhotoConsentStatus {
  /** children in the audience */
  total: number
  withConsent: number
  missing: number
}

interface OrgChild {
  id: string
  data: FirebaseFirestore.DocumentData
}

async function loadAssignedChildren(db: Firestore, orgId: string): Promise<OrgChild[]> {
  const snap = await db.collection(`organizations/${orgId}/children`).get()
  return snap.docs
    .filter((d) => d.data().assigned === true)
    .map((d) => ({ id: d.id, data: d.data() }))
}

export const hasConsent = (data: FirebaseFirestore.DocumentData): boolean =>
  data.photoConsent?.granted === true

/** The children a post to this audience is about. */
export async function audienceChildren(
  db: Firestore,
  orgId: string,
  audience: PostAudience
): Promise<OrgChild[]> {
  const all = await loadAssignedChildren(db, orgId)
  if (audience.type === 'organization') return all
  if (audience.type === 'child') return all.filter((c) => c.id === audience.childId)

  const parents = await db
    .collection(`specialists/${audience.groupOwnerId}/groups/${audience.groupId}/parents`)
    .get()
  const inGroup = new Set<string>()
  for (const p of parents.docs) {
    for (const id of (p.data().childIds as string[] | undefined) ?? []) inGroup.add(id)
  }
  return all.filter((c) => inGroup.has(c.id))
}

export async function photoConsentStatus(
  db: Firestore,
  orgId: string,
  audience: PostAudience
): Promise<PhotoConsentStatus> {
  const children = await audienceChildren(db, orgId, audience)
  const withConsent = children.filter((c) => hasConsent(c.data)).length
  return { total: children.length, withConsent, missing: children.length - withConsent }
}

export interface ConsentListItem {
  id: string
  name: string
  granted: boolean
  recordedAt: string | null
  note: string | null
}

export async function listConsents(db: Firestore, orgId: string): Promise<ConsentListItem[]> {
  const children = await loadAssignedChildren(db, orgId)
  return children
    .map((c) => {
      const recordedAt = c.data.photoConsent?.recordedAt
      const date =
        recordedAt instanceof Date
          ? recordedAt
          : typeof recordedAt?.toDate === 'function'
            ? (recordedAt.toDate() as Date)
            : null
      return {
        id: c.id,
        name: pickStoredProfileName(c.data) ?? '—',
        granted: hasConsent(c.data),
        recordedAt: date ? date.toISOString() : null,
        note: (c.data.photoConsent?.note as string | undefined) ?? null,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}
