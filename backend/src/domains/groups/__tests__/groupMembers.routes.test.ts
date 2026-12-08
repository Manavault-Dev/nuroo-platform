/**
 * Groups keep children: real routes and the roster over an in-memory Firestore.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import Fastify from 'fastify'
import { fakeFirestore, resetStore, store } from '../../expenses/__tests__/fakeFirestore.js'

type Member = { uid: string; role: 'org_admin' | 'specialist'; branchId?: string | null }
let member: Member = { uid: 'admin1', role: 'org_admin', branchId: null }

vi.mock('../../../infrastructure/auth/rbac.js', () => ({
  requireOrgMember: async () => member,
  memberBranchScope: (m: Member) => m.branchId ?? null,
}))
vi.mock('../../../infrastructure/database/firebase.js', async () => {
  const { fakeFirestore } = await import('../../expenses/__tests__/fakeFirestore.js')
  return { getFirestore: () => fakeFirestore }
})
const audited = vi.fn()
vi.mock('../../../infrastructure/audit/audit.js', () => ({
  writeAudit: (e: unknown) => audited(e),
}))

const db = fakeFirestore as unknown as import('firebase-admin/firestore').Firestore
const GROUP = 'specialists/s1/groups/g1'

async function call(method: 'GET' | 'POST' | 'DELETE', url: string, payload?: unknown) {
  const app = Fastify({ logger: false })
  app.decorateRequest('user', null)
  app.addHook('preHandler', async (req) => {
    ;(req as unknown as { user: { uid: string } }).user = { uid: member.uid }
  })
  const { groupMembersRoute } = await import('../groupMembers.routes.js')
  await app.register(groupMembersRoute)
  await app.ready()
  const res = await app.inject({ method, url, payload: payload as never })
  await app.close()
  return res
}

const roster = () =>
  [...store.keys()]
    .filter((k) => k.startsWith(`${GROUP}/roster/`))
    .map((k) => k.slice(k.lastIndexOf('/') + 1))
    .sort()

beforeEach(() => {
  resetStore()
  audited.mockReset()
  member = { uid: 'admin1', role: 'org_admin', branchId: null }
  store.set(GROUP, { orgId: 'o1', name: 'Солнышко' })
  store.set('specialists/s2/groups/g2', { orgId: 'o1', name: 'Звёздочки' })
  // a child the centre added itself: no parent yet
  store.set('organizations/o1/children/solo', { assigned: true, name: 'Айдана', branchId: 'b1' })
  // a child whose parent connected
  store.set('organizations/o1/children/kid', {
    assigned: true,
    name: 'Тимур',
    branchId: 'b1',
    parentUserId: 'p1',
  })
  store.set('organizations/o1/children/far', { assigned: true, name: 'Мира', branchId: 'b2' })
  store.set('organizations/o1/children/gone', { assigned: false, name: 'Бывший' })
  store.set('users/p1', { name: 'Мээрим' })
})

describe('adding children to a group', () => {
  it('an administrator adds a child with no parent yet to a specialist’s group', async () => {
    const res = await call('POST', '/orgs/o1/groups/g1/children', {
      childIds: ['solo', 'kid'],
      ownerId: 's1',
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ ok: true, added: 2 })
    expect(roster()).toEqual(['kid', 'solo'])
    expect(store.get(`${GROUP}/roster/solo`)).toMatchObject({ childId: 'solo', addedBy: 'admin1' })
    expect(audited).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'group.children_added', entityType: 'group' })
    )
  })

  it('adding again changes nothing', async () => {
    await call('POST', '/orgs/o1/groups/g1/children', { childIds: ['solo'], ownerId: 's1' })
    const res = await call('POST', '/orgs/o1/groups/g1/children', {
      childIds: ['solo'],
      ownerId: 's1',
    })
    expect(res.json()).toEqual({ ok: true, added: 0 })
  })

  it('a specialist adds to their own group, not to someone else’s', async () => {
    member = { uid: 's1', role: 'specialist', branchId: null }
    expect(
      (await call('POST', '/orgs/o1/groups/g1/children', { childIds: ['solo'] })).statusCode
    ).toBe(200)
    expect(
      (await call('POST', '/orgs/o1/groups/g2/children', { childIds: ['solo'], ownerId: 's2' }))
        .statusCode
    ).toBe(403)
    expect(store.has('specialists/s2/groups/g2/roster/solo')).toBe(false)
  })

  it('takes only children on the roster, and in the person’s branch', async () => {
    member = { uid: 'admin1', role: 'org_admin', branchId: 'b1' }
    const res = await call('POST', '/orgs/o1/groups/g1/children', {
      childIds: ['solo', 'far', 'gone', 'nobody'],
      ownerId: 's1',
    })
    expect(res.statusCode).toBe(422)
    expect(res.json()).toMatchObject({
      code: 'CHILDREN_NOT_AVAILABLE',
      childIds: ['far', 'gone', 'nobody'],
    })
    expect(roster()).toEqual([])
  })

  it('a group of another centre is not found', async () => {
    store.set(GROUP, { orgId: 'o2', name: 'Чужая' })
    const res = await call('POST', '/orgs/o1/groups/g1/children', {
      childIds: ['solo'],
      ownerId: 's1',
    })
    expect(res.statusCode).toBe(404)
  })

  it('refuses ids that are not ids', async () => {
    const res = await call('POST', '/orgs/o1/groups/g1/children', { childIds: ['../x'] })
    expect(res.statusCode).toBe(400)
  })
})

describe('the children to choose from', () => {
  it('lists the roster in the person’s branch, marking those already in the group', async () => {
    member = { uid: 's1', role: 'specialist', branchId: 'b1' }
    await call('POST', '/orgs/o1/groups/g1/children', { childIds: ['kid'] })

    const res = await call('GET', '/orgs/o1/groups/g1/candidates')
    expect(res.statusCode).toBe(200)
    expect(res.json().children).toEqual([
      { childId: 'solo', name: 'Айдана', age: null, parentName: null, inGroup: false },
      { childId: 'kid', name: 'Тимур', age: null, parentName: 'Мээрим', inGroup: true },
    ])
  })
})

describe('taking a child out', () => {
  it('takes it out of the group only', async () => {
    await call('POST', '/orgs/o1/groups/g1/children', { childIds: ['solo'], ownerId: 's1' })
    const res = await call('DELETE', '/orgs/o1/groups/g1/children/solo?ownerId=s1')
    expect(res.json()).toEqual({ ok: true, removed: true })
    expect(roster()).toEqual([])
    expect(store.get('organizations/o1/children/solo')?.assigned).toBe(true)
    const again = await call('DELETE', '/orgs/o1/groups/g1/children/solo?ownerId=s1')
    expect(again.json()).toEqual({ ok: true, removed: false })
  })
})

describe('groups kept by families before', () => {
  beforeEach(() => {
    store.set(`${GROUP}/parents/p1`, { childIds: ['kid'] })
    store.set(GROUP, { orgId: 'o1', name: 'Солнышко', childIds: ['solo'] })
  })

  it('are read as they were', async () => {
    const { childIdsOfGroup } = await import('../groupRoster.js')
    expect((await childIdsOfGroup(db, 's1', 'g1')).sort()).toEqual(['kid', 'solo'])
  })

  it('move onto the roster at the first change, losing no one', async () => {
    await call('POST', '/orgs/o1/groups/g1/children', { childIds: ['far'], ownerId: 's1' })
    expect(roster()).toEqual(['far', 'kid', 'solo'])
    expect(store.has(`${GROUP}/parents/p1`)).toBe(false)
    expect(store.get(GROUP)).not.toHaveProperty('childIds')
  })

  it('the old family route now adds the family’s children', async () => {
    store.delete(`${GROUP}/parents/p1`)
    const res = await call('POST', '/orgs/o1/groups/g1/parents', {
      parentUserId: 'p1',
      ownerId: 's1',
    })
    expect(res.statusCode).toBe(200)
    expect(roster()).toEqual(['kid', 'solo'])
  })
})

describe('who the group reaches', () => {
  beforeEach(async () => {
    await call('POST', '/orgs/o1/groups/g1/children', {
      childIds: ['solo', 'kid'],
      ownerId: 's1',
    })
  })

  it('news for the group goes to the parents of its children who have connected', async () => {
    const { resolveRecipients } = await import('../../orgPosts/orgPosts.service.js')
    expect(
      await resolveRecipients(db, 'o1', { type: 'group', groupId: 'g1', groupOwnerId: 's1' })
    ).toEqual(['p1'])
  })

  it('a parent who connects later sees the group’s news through the child', async () => {
    const { canParentSee, makeParentContext } = await import('../../orgPosts/orgPosts.service.js')
    const post = { audience: { type: 'group', groupId: 'g1', groupOwnerId: 's1' } }
    expect(await canParentSee(db, 'o1', post, makeParentContext('p2', ['solo']))).toBe(true)
    expect(await canParentSee(db, 'o1', post, makeParentContext('p3', ['far']))).toBe(false)
  })

  it('a child leaving the centre leaves its groups, and comes back to them', async () => {
    const { removeChildFromOrgGroups, returnChildToGroups } = await import('../groupRoster.js')
    store.set('organizations/o1/members/s1', { role: 'specialist' })
    const links = await removeChildFromOrgGroups(db, 'o1', 'solo')
    expect(links).toEqual([{ specialistId: 's1', groupId: 'g1' }])
    expect(roster()).toEqual(['kid'])
    expect(await returnChildToGroups(db, 'o1', 'solo', links, 'admin1')).toBe(1)
    expect(roster()).toEqual(['kid', 'solo'])
  })
})
