import type { FastifyPluginAsync } from 'fastify'
import type admin from 'firebase-admin'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { isParentConnected, pickStoredProfileName } from '../children/children.service.js'
import { isStaffArchived } from '../children/childArchive.js'

/**
 * GET /parent/children — the family: every child of the calling parent, in every centre.
 *
 * A parent with two or three children (often in the same centre) uses ONE account and
 * switches between them in the app. This is the list the switcher shows.
 *
 * Where children come from:
 *  - the account's own child profile (the app keeps it on `users/{uid}`, id = uid) — the
 *    one the parent filled in at sign-up, with its at-home tasks and progress;
 *  - every centre the parent is connected to: `organizations/{orgId}/children` where
 *    `parentUserId` is the caller — connected and not in the centre's archive.
 *
 * One child can appear several times (filled in at sign-up AND added by a centre under
 * its own id, or added by two centres). Those are merged into one entry by first name
 * (and date of birth, when both sides know it); each centre keeps the id it uses, in
 * `centres[].childId`, so the app asks every centre about the right record.
 */

export interface FamilyCentre {
  orgId: string
  orgName: string
  /** the id this centre uses for the child — what centre requests must be made with */
  childId: string
}

export interface FamilyChild {
  /** stable id for the app (the account's own id for the sign-up child) */
  id: string
  name: string
  /** YYYY-MM-DD when known */
  dateOfBirth: string | null
  photoUrl: string | null
  /** at-home tasks and progress live on the account itself for this child */
  homeProfile: boolean
  centres: FamilyCentre[]
}

/** One sighting of a child: the account profile, or one centre's record. */
export interface ChildSighting {
  id: string
  name: string | null
  dateOfBirth: string | null
  photoUrl: string | null
  centre: FamilyCentre | null
}

const firstName = (name: string | null): string =>
  (name ?? '').trim().toLowerCase().replace(/ё/g, 'е').split(/\s+/)[0] ?? ''

function sameChild(a: ChildSighting | FamilyChild, b: ChildSighting): boolean {
  if (a.id === b.id) return true
  const fa = firstName(a.name)
  if (!fa || fa !== firstName(b.name)) return false
  // Same first name in one family is the same child — unless both dates are known and differ.
  return !a.dateOfBirth || !b.dateOfBirth || a.dateOfBirth === b.dateOfBirth
}

/** Pure: merges the sightings into the family, the sign-up child first. */
export function mergeFamily(home: ChildSighting | null, seen: ChildSighting[]): FamilyChild[] {
  const family: FamilyChild[] = []
  if (home) {
    family.push({
      id: home.id,
      name: home.name ?? '',
      dateOfBirth: home.dateOfBirth,
      photoUrl: home.photoUrl,
      homeProfile: true,
      centres: [],
    })
  }
  for (const s of seen) {
    const match = family.find((c) => sameChild(c, s))
    if (match) {
      if (s.centre && !match.centres.some((c) => c.orgId === s.centre!.orgId)) {
        match.centres.push(s.centre)
      }
      // the centre usually knows the full name and the date of birth better
      if (s.name && s.name.length > match.name.length) match.name = s.name
      match.dateOfBirth ??= s.dateOfBirth
      match.photoUrl ??= s.photoUrl
    } else {
      family.push({
        id: s.id,
        name: s.name ?? '',
        dateOfBirth: s.dateOfBirth,
        photoUrl: s.photoUrl,
        homeProfile: false,
        centres: s.centre ? [s.centre] : [],
      })
    }
  }
  const signUpChild = family.filter((c) => c.homeProfile)
  const others = family
    .filter((c) => !c.homeProfile)
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  return [...signUpChild, ...others]
}

function isoDay(value: unknown): string | null {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  const toDate = (value as { toDate?: () => Date } | null)?.toDate
  if (typeof toDate === 'function') return toDate.call(value).toISOString().slice(0, 10)
  return null
}

const photoOf = (d: admin.firestore.DocumentData | undefined): string | null =>
  (typeof d?.photoUrl === 'string' && d.photoUrl) ||
  (typeof d?.avatarUrl === 'string' && d.avatarUrl) ||
  null

/** The child the parent filled in at sign-up, if they did. */
function homeSighting(uid: string, user: admin.firestore.DocumentData | undefined) {
  // On the account, `name` is the CHILD's name (the parent's own name lives elsewhere).
  const name = typeof user?.name === 'string' && user.name.trim() ? user.name.trim() : null
  if (!name && !user?.childName) return null
  return {
    id: uid,
    name: name ?? String(user!.childName).trim(),
    dateOfBirth: isoDay(user?.dateOfBirth ?? user?.birthDate),
    photoUrl: photoOf(user),
    centre: null,
  } satisfies ChildSighting
}

/** The centres the parent is connected to, as the account records them. */
function connectedOrgIds(user: admin.firestore.DocumentData | undefined): string[] {
  const ids = new Set<string>()
  const byId = (user?.linkedOrganizationsById ?? {}) as Record<string, { orgId?: string }>
  for (const [key, entry] of Object.entries(byId)) ids.add(entry?.orgId || key)
  if (typeof user?.activeOrgId === 'string' && user.activeOrgId) ids.add(user.activeOrgId)
  return [...ids]
}

export async function loadFamily(db: admin.firestore.Firestore, uid: string) {
  const user = (await db.doc(`users/${uid}`).get()).data()
  const orgIds = connectedOrgIds(user)

  const perOrg = await Promise.all(
    orgIds.map(async (orgId) => {
      const [orgSnap, kids] = await Promise.all([
        db.doc(`organizations/${orgId}`).get(),
        db.collection(`organizations/${orgId}/children`).where('parentUserId', '==', uid).get(),
      ])
      const orgName = (orgSnap.data()?.name as string | undefined)?.trim() || ''
      const live = kids.docs.filter(
        (d) => isParentConnected(d.data()) && !isStaffArchived(d.data())
      )
      return Promise.all(
        live.map(async (d): Promise<ChildSighting> => {
          const link = d.data()
          // the centre's full record (date of birth, a better name) when it has one
          const record = (await db.doc(`children/${d.id}`).get()).data()
          return {
            id: d.id,
            name: pickStoredProfileName(link) ?? pickStoredProfileName(record),
            dateOfBirth: isoDay(link.dateOfBirth ?? record?.dateOfBirth),
            photoUrl: photoOf(link) ?? photoOf(record),
            centre: { orgId, orgName, childId: d.id },
          }
        })
      )
    })
  )

  return mergeFamily(homeSighting(uid, user), perOrg.flat())
}

const childSchema = {
  type: 'object',
  required: ['id', 'name', 'dateOfBirth', 'photoUrl', 'homeProfile', 'centres'],
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    dateOfBirth: { type: ['string', 'null'] },
    photoUrl: { type: ['string', 'null'] },
    homeProfile: { type: 'boolean' },
    centres: {
      type: 'array',
      items: {
        type: 'object',
        required: ['orgId', 'orgName', 'childId'],
        properties: {
          orgId: { type: 'string' },
          orgName: { type: 'string' },
          childId: { type: 'string' },
        },
      },
    },
  },
} as const

export const parentFamilyRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    '/parent/children',
    {
      schema: {
        tags: ['Users'],
        summary: "The calling parent's children, in every centre — for the child switcher",
        response: {
          200: {
            type: 'object',
            required: ['ok', 'children'],
            properties: {
              ok: { type: 'boolean' },
              children: { type: 'array', items: childSchema },
            },
          },
          401: {
            type: 'object',
            required: ['error'],
            properties: { error: { type: 'string' } },
          },
        },
      },
    },
    async (request, reply) => {
      if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
      reply.header('Cache-Control', 'private, no-store')
      return { ok: true, children: await loadFamily(getFirestore(), request.user.uid) }
    }
  )
}
