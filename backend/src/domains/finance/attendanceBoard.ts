/**
 * Who is here today, by group. A teacher opens their group, everyone counts as present, and
 * only the few who are not are marked. This file holds the rules (which children a person may
 * see and mark, how groups and statuses are put together, how a day is saved); the routes are in
 * attendanceBoard.routes.ts.
 *
 * Attendance is kept per child and day at `organizations/{org}/attendance/{date}_{childId}`
 * — the same records the mobile app already reads and writes.
 */
import type { Firestore } from 'firebase-admin/firestore'
import { childIdsOfGroup } from '../groups/groupRoster.js'
import { fetchAllOrgGroups, getSpecialistDisplayName } from '../groups/groups.service.js'
import {
  onVacation,
  docToVacation,
  type Vacation,
  type VacationReason,
} from '../payments/board/vacation.js'
import { isActiveOrgChild, resolveChildName } from './orgFinance.routes.js'

const CHILDREN = (orgId: string) => `organizations/${orgId}/children`
const ATTENDANCE = (orgId: string) => `organizations/${orgId}/attendance`

export type DayStatus = 'present' | 'absent' | 'late'
/** what the board shows: a saved status, "vacation" for a child away, or nothing yet */
export type ShownStatus = DayStatus | 'vacation' | null

export interface StaffMember {
  uid: string
  role: string
}

export interface OrgChild {
  id: string
  name: string
  branchId: string | null
  assignedSpecialistId: string | null
  vacation: Vacation | null
}

export interface RawGroup {
  id: string
  name: string
  color: string | null
  ownerId: string
  ownerName: string | null
  childIds: string[]
}

export interface BoardChild {
  childId: string
  name: string
  status: ShownStatus
  /** the vacation that makes the child away today */
  vacation: { from: string; to: string | null; reason: VacationReason } | null
}

export interface BoardGroup {
  /** `g:{ownerId}:{groupId}` for a group, `none` for children without one */
  key: string
  name: string
  color: string | null
  ownerName: string | null
  children: BoardChild[]
  /** when the day of this group was last saved; null while nothing was */
  markedAt: string | null
}

export interface DayRecord {
  status: DayStatus
  markedAt: string | null
}

/**
 * Put the groups together for one day. A group a person sees holds the children of that group
 * they may see; children in no group go to one list apart. Pure.
 */
export function assembleBoard(input: {
  groups: RawGroup[]
  children: Map<string, OrgChild>
  records: Map<string, DayRecord>
  date: string
  /** an admin of one branch sees that branch's children only */
  branchScope: string | null
  /** children outside every group: all of them for an admin, one's own for a specialist */
  ungroupedFor: 'all' | string
}): BoardGroup[] {
  const { groups, children, records, date, branchScope, ungroupedFor } = input
  const visible = (c: OrgChild) => !branchScope || c.branchId === branchScope

  const shown = (c: OrgChild): BoardChild => {
    const record = records.get(c.id)
    const away = onVacation(c.vacation, date)
    return {
      childId: c.id,
      name: c.name,
      status: record ? record.status : away ? 'vacation' : null,
      vacation:
        away && c.vacation
          ? { from: c.vacation.from, to: c.vacation.to, reason: c.vacation.reason }
          : null,
    }
  }
  const lastMarked = (list: OrgChild[]) =>
    list
      .map((c) => records.get(c.id)?.markedAt ?? null)
      .filter((t): t is string => !!t)
      .sort()
      .pop() ?? null
  const byName = (a: OrgChild, b: OrgChild) => a.name.localeCompare(b.name, 'ru')

  const grouped = new Set<string>()
  const out: BoardGroup[] = []
  for (const group of groups) {
    const members = [...new Set(group.childIds)]
      .map((id) => children.get(id))
      .filter((c): c is OrgChild => !!c)
    members.forEach((c) => grouped.add(c.id))
    const mine = members.filter(visible).sort(byName)
    if (branchScope && mine.length === 0) continue
    out.push({
      key: `g:${group.ownerId}:${group.id}`,
      name: group.name,
      color: group.color,
      ownerName: group.ownerName,
      children: mine.map(shown),
      markedAt: lastMarked(mine),
    })
  }

  const loose = [...children.values()]
    .filter((c) => !grouped.has(c.id) && visible(c))
    .filter((c) => ungroupedFor === 'all' || c.assignedSpecialistId === ungroupedFor)
    .sort(byName)
  if (loose.length > 0) {
    out.push({
      key: 'none',
      name: '',
      color: null,
      ownerName: null,
      children: loose.map(shown),
      markedAt: lastMarked(loose),
    })
  }
  return out
}

async function loadOrgChildren(db: Firestore, orgId: string): Promise<Map<string, OrgChild>> {
  const snap = await db.collection(CHILDREN(orgId)).get()
  const map = new Map<string, OrgChild>()
  for (const doc of snap.docs) {
    const data = doc.data()
    if (!isActiveOrgChild(data)) continue
    const rawName = (data.childName || data.name) as string | undefined
    const name =
      rawName && rawName !== 'Unknown'
        ? rawName
        : await resolveChildName(db, doc.id, data.parentUserId as string | undefined)
    map.set(doc.id, {
      id: doc.id,
      name,
      branchId: (data.branchId as string | null | undefined) ?? null,
      assignedSpecialistId: (data.assignedSpecialistId as string | null | undefined) ?? null,
      vacation: docToVacation(data),
    })
  }
  return map
}

/** All groups of the organization: every staff member works with every child (Dec 2026). */
export async function loadGroups(db: Firestore, orgId: string): Promise<RawGroup[]> {
  const rows = await fetchAllOrgGroups(db, orgId)
  const owners = new Map<string, string | null>()
  const out: RawGroup[] = []
  for (const { doc, ownerId } of rows) {
    const data = doc.data()
    if (!owners.has(ownerId)) owners.set(ownerId, await getSpecialistDisplayName(db, ownerId))
    out.push({
      id: doc.id,
      name: String(data.name ?? ''),
      color: (data.color as string | undefined) ?? null,
      ownerId,
      ownerName: owners.get(ownerId) ?? null,
      childIds: await childIdsOfGroup(db, ownerId, doc.id, data),
    })
  }
  return out
}

async function loadRecords(
  db: Firestore,
  orgId: string,
  date: string
): Promise<Map<string, DayRecord>> {
  const snap = await db.collection(ATTENDANCE(orgId)).where('date', '==', date).get()
  const map = new Map<string, DayRecord>()
  for (const doc of snap.docs) {
    const d = doc.data()
    if (!['present', 'absent', 'late'].includes(d.status)) continue
    map.set(String(d.childId), {
      status: d.status as DayStatus,
      markedAt: d.markedAt?.toDate?.()?.toISOString?.() ?? null,
    })
  }
  return map
}

export async function loadAttendanceBoard(
  db: Firestore,
  orgId: string,
  member: StaffMember,
  branchScope: string | null,
  date: string
): Promise<BoardGroup[]> {
  const [groups, children, records] = await Promise.all([
    loadGroups(db, orgId),
    loadOrgChildren(db, orgId),
    loadRecords(db, orgId, date),
  ])
  return assembleBoard({
    groups,
    children,
    records,
    date,
    branchScope,
    ungroupedFor: 'all',
  })
}

/** The children a person may mark and put on vacation: the ones the board shows them. */
export async function visibleChildren(
  db: Firestore,
  orgId: string,
  member: StaffMember,
  branchScope: string | null
): Promise<Map<string, OrgChild>> {
  const [groups, children] = await Promise.all([loadGroups(db, orgId), loadOrgChildren(db, orgId)])
  const board = assembleBoard({
    groups,
    children,
    records: new Map(),
    date: '0000-00-00',
    branchScope,
    ungroupedFor: 'all',
  })
  const allowed = new Map<string, OrgChild>()
  for (const group of board) {
    for (const c of group.children) {
      const child = children.get(c.childId)
      if (child) allowed.set(c.childId, child)
    }
  }
  return allowed
}

/** What a day is saved with: a status, or `none` to take a mark back (no mark is no record). */
export type SaveStatus = DayStatus | 'none'

export type SaveDayResult =
  | { ok: true; saved: number; newlyAbsent: Array<{ childId: string; name: string }> }
  | { ok: false; code: 'NOT_ALLOWED'; childIds: string[] }

/**
 * Save the day for many children at once: the whole group in one go. Every child must be one the
 * person may mark, or nothing is saved. Marking a child present clears an earlier note.
 *
 * A child nobody marked has no record, and counts nowhere (not as present either): `none` removes
 * a mark that was made by mistake.
 */
export async function saveAttendanceDay(
  db: Firestore,
  orgId: string,
  member: StaffMember,
  branchScope: string | null,
  date: string,
  entries: Array<{ childId: string; status: SaveStatus }>,
  now: Date = new Date()
): Promise<SaveDayResult> {
  const allowed = await visibleChildren(db, orgId, member, branchScope)
  const last = new Map(entries.map((e) => [e.childId, e.status]))
  const refused = [...last.keys()].filter((id) => !allowed.has(id))
  if (refused.length > 0) return { ok: false, code: 'NOT_ALLOWED', childIds: refused }

  const record = (childId: string) => db.doc(`${ATTENDANCE(orgId)}/${date}_${childId}`)
  // A group is saved whole each time: only a mark that changes to "absent" is news.
  const absent = [...last].filter(([, status]) => status === 'absent').map(([childId]) => childId)
  const before = await Promise.all(absent.map((childId) => record(childId).get()))
  const newlyAbsent = absent
    .filter((_, i) => before[i].data()?.status !== 'absent')
    .map((childId) => ({ childId, name: allowed.get(childId)!.name }))

  const batch = db.batch()
  let saved = 0
  for (const [childId, status] of last) {
    if (status === 'none') {
      batch.delete(record(childId))
      continue
    }
    saved += 1
    batch.set(
      record(childId),
      {
        childId,
        childName: allowed.get(childId)!.name,
        date,
        status,
        ...(status === 'present' ? { note: null } : {}),
        markedBy: member.uid,
        markedAt: now,
      },
      { merge: true }
    )
  }
  await batch.commit()
  return { ok: true, saved, newlyAbsent }
}
