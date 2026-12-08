/**
 * Parent <-> organization connection: connecting by invite / group link, and every way
 * of disconnecting (parent leaves, organization disconnects the parent, child removed).
 *
 * The in-memory Firestore merges and deletes the way the real one does, so the mistakes
 * these rules guard against (a merge that cannot delete a key, a child that stays
 * "owned" by a parent who left) cannot pass here.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

type Doc = Record<string, unknown>
const store = new Map<string, Doc>()
const DELETE = Symbol('delete')

vi.mock('firebase-admin', () => {
  class FieldPath {
    segments: string[]
    constructor(...segments: string[]) {
      this.segments = segments
    }
  }
  const Timestamp = {
    now: () => ({ toDate: () => new Date('2026-11-28T10:00:00Z'), iso: 'NOW' }),
    fromDate: (d: Date) => ({ toDate: () => d, iso: d.toISOString() }),
  }
  return {
    default: {
      firestore: { FieldPath, Timestamp, FieldValue: { delete: () => DELETE } },
    },
  }
})

/** A copy of a document, as a read gives one; time stamps (with toDate) are kept as they are. */
const copy = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(copy)
    : isPlain(v)
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)]))
      : v

const isPlain = (v: unknown): v is Doc =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !('toDate' in (v as object))

function deepMerge(target: Doc, source: Doc): Doc {
  const out: Doc = { ...target }
  for (const [k, v] of Object.entries(source)) {
    if (v === DELETE) delete out[k]
    else if (isPlain(v) && isPlain(out[k])) out[k] = deepMerge(out[k] as Doc, v)
    else out[k] = v
  }
  return out
}

function applyField(doc: Doc, segments: string[], value: unknown): Doc {
  const [head, ...tail] = segments
  const out: Doc = { ...doc }
  if (tail.length === 0) {
    if (value === DELETE) delete out[head]
    else out[head] = value
  } else out[head] = applyField(isPlain(out[head]) ? (out[head] as Doc) : {}, tail, value)
  return out
}

function update(path: string, args: unknown[]) {
  if (!store.has(path)) throw new Error(`NOT_FOUND: ${path}`)
  let doc = store.get(path)!
  if (isPlain(args[0]) && !('segments' in (args[0] as object))) {
    for (const [k, v] of Object.entries(args[0] as Doc)) doc = applyField(doc, k.split('.'), v)
  } else {
    for (let i = 0; i < args.length; i += 2) {
      const f = args[i] as { segments?: string[] } | string
      doc = applyField(doc, typeof f === 'string' ? f.split('.') : f.segments!, args[i + 1])
    }
  }
  store.set(path, doc)
}

function docRef(path: string) {
  return {
    id: path.split('/').pop()!,
    path,
    get: async () => ({
      exists: store.has(path),
      data: () => (store.has(path) ? (copy(store.get(path)) as Doc) : undefined),
    }),
    set: async (data: Doc, o?: { merge?: boolean }) => {
      store.set(path, o?.merge ? deepMerge(store.get(path) ?? {}, data) : { ...data })
    },
    update: async (...args: unknown[]) => update(path, args),
    delete: async () => {
      store.delete(path)
    },
  }
}

function collectionRef(path: string, filters: Array<[string, unknown]> = []) {
  return {
    where: (field: string, _op: string, value: unknown) =>
      collectionRef(path, [...filters, [field, value]]),
    get: async () => {
      const docs = [...store.entries()]
        .filter(([p]) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/'))
        .filter(([, d]) => filters.every(([f, v]) => d[f] === v))
        .map(([p, d]) => ({ ...docRef(p), data: () => copy(d) as Doc, ref: docRef(p) }))
      return { empty: docs.length === 0, docs }
    },
  }
}

const db = {
  doc: (path: string) => docRef(path),
  collection: (path: string) => collectionRef(path),
  batch: () => {
    const ops: Array<() => void> = []
    return {
      update: (ref: { path: string }, data: Doc) => ops.push(() => update(ref.path, [data])),
      commit: async () => ops.forEach((op) => op()),
    }
  },
} as never

import {
  connectParentToOrg,
  disconnectParentFromOrg,
  forgetOrgOnParent,
  isActiveOrgParent,
  isParentConnected,
  removeChildFromOrg,
} from '../children.service.js'

const linked = (orgId: string, orgName: string) => ({ orgId, orgName })

beforeEach(() => {
  store.clear()
  store.set('organizations/o1', { name: 'AlphaKids' })
  store.set('organizations/o2', { name: 'Umka' })
})

describe('isParentConnected', () => {
  it('is true for a child linked to a parent', () => {
    expect(isParentConnected({ parentUserId: 'u1' })).toBe(true)
    expect(isParentConnected({ parentUserId: 'u1', assigned: true })).toBe(true)
  })

  it('is false once the child was released, or never had a parent', () => {
    expect(isParentConnected({ parentUserId: 'u1', assigned: false })).toBe(false)
    expect(isParentConnected({ assigned: false })).toBe(false)
    expect(isParentConnected({})).toBe(false)
    expect(isParentConnected(undefined)).toBe(false)
  })
})

describe('connectParentToOrg', () => {
  it('lists the organization on the parent and in the organization parents list', async () => {
    store.set('users/u1', { fullName: 'Мама' })

    await connectParentToOrg(db, { orgId: 'o1', parentUid: 'u1', source: 'child_invite' })

    expect(store.get('users/u1')?.linkedOrganizationsById).toMatchObject({
      o1: { orgId: 'o1', orgName: 'AlphaKids', source: 'child_invite' },
    })
    expect(store.get('orgParents/o1/parents/u1')).toMatchObject({ source: 'child_invite' })
  })

  it('keeps the parent’s other organizations and does not touch the rest of the profile', async () => {
    store.set('users/u1', {
      fullName: 'Мама',
      linkedOrganizationsById: { o2: linked('o2', 'Umka') },
    })

    await connectParentToOrg(db, { orgId: 'o1', parentUid: 'u1', source: 'group_link' })

    const user = store.get('users/u1')!
    expect(Object.keys(user.linkedOrganizationsById as object).sort()).toEqual(['o1', 'o2'])
    expect(user.fullName).toBe('Мама')
  })

  it('is safe to repeat and keeps the first source and join date', async () => {
    store.set('users/u1', {})
    await connectParentToOrg(db, { orgId: 'o1', parentUid: 'u1', source: 'child_invite' })
    const first = structuredClone(store.get('users/u1')!.linkedOrganizationsById)

    await connectParentToOrg(db, { orgId: 'o1', parentUid: 'u1', source: 'group_link' })

    expect(store.get('users/u1')!.linkedOrganizationsById).toEqual(first)
    expect(store.get('orgParents/o1/parents/u1')).toMatchObject({ source: 'child_invite' })
  })

  it('can connect again after leaving', async () => {
    store.set('users/u1', {})
    await connectParentToOrg(db, { orgId: 'o1', parentUid: 'u1', source: 'child_invite' })
    await forgetOrgOnParent(db, 'o1', 'u1')
    expect(store.get('users/u1')!.linkedOrganizationsById).toEqual({})

    await connectParentToOrg(db, { orgId: 'o1', parentUid: 'u1', source: 'group_link' })

    expect(store.get('users/u1')!.linkedOrganizationsById).toHaveProperty('o1')
  })

  it('brings a parent back from the centre’s archive with the contacts it kept', async () => {
    store.set('users/u1', {})
    store.set('orgParents/o1/parents/u1', {
      phone: '+996555000000',
      archivedAt: { toDate: () => new Date() },
      archiveReason: 'children_archived',
    })

    await connectParentToOrg(db, { orgId: 'o1', parentUid: 'u1', source: 'restore' })

    const record = store.get('orgParents/o1/parents/u1')!
    expect(record.phone).toBe('+996555000000')
    expect('archivedAt' in record).toBe(false)
    expect('archiveReason' in record).toBe(false)
  })

  it('says which parent records are in the archive', () => {
    const snap = (data?: Doc) => ({ exists: !!data, data: () => data })
    expect(isActiveOrgParent(snap({ source: 'x' }))).toBe(true)
    expect(isActiveOrgParent(snap({ archivedAt: {} }))).toBe(false)
    expect(isActiveOrgParent(snap())).toBe(false)
  })
})

describe('disconnectParentFromOrg', () => {
  beforeEach(() => {
    store.set('users/u1', {
      linkedOrganizationsById: { o1: linked('o1', 'AlphaKids') },
      activeOrgId: 'o1',
      activeOrgName: 'AlphaKids',
      parent_mode: 'connected',
    })
    store.set('orgParents/o1/parents/u1', { source: 'child_invite' })
    store.set('organizations/o1/children/c1', { parentUserId: 'u1', assigned: true })
    store.set('organizations/o1/children/c2', { parentUserId: 'other', assigned: true })
  })

  it('releases the parent’s children so they can be connected again', async () => {
    const result = await disconnectParentFromOrg(db, 'o1', 'u1')

    expect(result).toMatchObject({ childrenUnlinked: 1, standalone: true })
    const child = store.get('organizations/o1/children/c1')!
    expect(child.assigned).toBe(false)
    expect(child.previousParentUserId).toBe('u1')
    expect('parentUserId' in child).toBe(false)
    expect(isParentConnected(child)).toBe(false)
    // somebody else's child is untouched
    expect(store.get('organizations/o1/children/c2')).toEqual({
      parentUserId: 'other',
      assigned: true,
    })
  })

  it('sends the parent back to the start: no organization, no active organization, standalone', async () => {
    await disconnectParentFromOrg(db, 'o1', 'u1')

    // the centre keeps the record and its contacts, in its archive
    expect(store.get('orgParents/o1/parents/u1')).toMatchObject({
      source: 'child_invite',
      archivedAt: expect.anything(),
      archiveReason: 'disconnected',
    })
    expect(store.get('users/u1')).toMatchObject({
      linkedOrganizationsById: {},
      activeOrgId: null,
      activeOrgName: null,
      workspaceMode: 'personal',
      parent_mode: 'standalone',
    })
  })
})

describe('removeChildFromOrg', () => {
  beforeEach(() => {
    store.set('users/u1', {
      linkedOrganizationsById: { o1: linked('o1', 'AlphaKids'), o2: linked('o2', 'Umka') },
      activeOrgId: 'o1',
      parent_mode: 'connected',
    })
    store.set('orgParents/o1/parents/u1', {})
    store.set('organizations/o1/children/c1', { parentUserId: 'u1', assigned: true })
  })

  it('returns the parent to the start of that organization when it was their only child', async () => {
    await removeChildFromOrg(db, 'o1', 'c1', 'admin1')

    const child = store.get('organizations/o1/children/c1')!
    expect(child).toMatchObject({ assigned: false, previousParentUserId: 'u1' })
    expect('parentUserId' in child).toBe(false)
    expect(store.get('orgParents/o1/parents/u1')).toMatchObject({
      archiveReason: 'children_archived',
    })
    const user = store.get('users/u1')!
    expect(Object.keys(user.linkedOrganizationsById as object)).toEqual(['o2'])
    expect(user).toMatchObject({ activeOrgId: null, activeOrgName: null })
    // another organization remains, so still connected overall
    expect(user.parent_mode).toBe('connected')
  })

  it('keeps the parent in the organization while another child of theirs remains', async () => {
    store.set('organizations/o1/children/c3', { parentUserId: 'u1', assigned: true })

    await removeChildFromOrg(db, 'o1', 'c1', 'admin1')

    expect(store.has('orgParents/o1/parents/u1')).toBe(true)
    expect(store.get('users/u1')!.linkedOrganizationsById).toHaveProperty('o1')
  })

  it('still removes a child nobody was connected to', async () => {
    store.set('organizations/o1/children/c9', { assigned: true })

    await removeChildFromOrg(db, 'o1', 'c9', 'admin1')

    expect(store.get('organizations/o1/children/c9')).toMatchObject({ assigned: false })
    expect(store.get('users/u1')!.linkedOrganizationsById).toHaveProperty('o1')
  })

  it('rejects a child that is not in the organization', async () => {
    await expect(removeChildFromOrg(db, 'o1', 'missing', 'admin1')).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})
