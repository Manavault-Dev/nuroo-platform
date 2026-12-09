/**
 * Who may change whom in a team — over the REAL membership checks (rbac) and an
 * in-memory Firestore. A branch admin runs their branch and nothing above it; the owner
 * can't be removed or demoted, only hand the centre over; a branch title decides the role.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from '../../orgPosts/__tests__/fakeFirestore.js'

const db = new FakeDb()

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../../infrastructure/audit/audit.js', () => ({ writeAudit: vi.fn() }))
vi.mock('../../../modules/notifications/index.js', () => ({ dispatch: vi.fn() }))
vi.mock('../../payments/planLimits.js', () => ({
  checkOrgHasFeature: vi.fn().mockResolvedValue({ ok: true }),
  checkOrgCanAddSpecialist: vi.fn().mockResolvedValue({ ok: true }),
}))
vi.mock('../orgTransfer.service.js', () => ({
  OWNERSHIP_TRANSFER_TYPE: 'ownership_transfer',
  completeOwnershipTransfer: vi.fn(),
}))

const M = (uid: string) => `organizations/o1/members/${uid}`

function seedWorld() {
  db.docs.clear()
  db.seed('organizations/o1', { name: 'ABC Center', isActive: true, createdBy: 'owner' })
  db.seed('organizations/o1/branches/b1', { name: 'Филиал 1' })
  db.seed('organizations/o1/branches/b2', { name: 'Филиал 2' })
  db.seed(M('owner'), { role: 'org_admin', status: 'active' })
  db.seed(M('hq2'), { role: 'org_admin', status: 'active' })
  db.seed(M('s0'), { role: 'specialist', status: 'active' })
  db.seed(M('ba'), {
    role: 'org_admin',
    status: 'active',
    branchId: 'b1',
    branchRole: 'branch_admin',
  })
  db.seed(M('t1'), { role: 'specialist', status: 'active', branchId: 'b1', branchRole: 'teacher' })
  db.seed(M('t2'), { role: 'specialist', status: 'active', branchId: 'b2', branchRole: 'teacher' })
  for (const uid of ['owner', 'hq2', 's0', 'ba', 't1', 't2']) {
    db.seed(`specialists/${uid}`, { fullName: uid, email: `${uid}@x.test` })
  }
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    const uid = request.headers['x-test-uid'] as string | undefined
    if (uid)
      (request as unknown as { user: unknown }).user = { uid, email: `${uid}@x.test`, claims: {} }
  })
  const { teamRoute } = await import('../team.routes.js')
  const { inviteCreationRoute } = await import('../../invitations/inviteCreation.routes.js')
  const { invitesAcceptRoute } = await import('../../invitations/invitesAccept.routes.js')
  await app.register(teamRoute)
  await app.register(inviteCreationRoute)
  await app.register(invitesAcceptRoute)
  await app.ready()
  return app
}

const as = (uid: string) => ({ 'x-test-uid': uid })
const member = (uid: string) => db.docs.get(M(uid)) as Record<string, unknown>

describe('team roles', () => {
  let app: FastifyInstance

  // the three route modules load once, slowly when the whole suite runs in parallel
  beforeAll(async () => {
    await Promise.all([
      import('../team.routes.js'),
      import('../../invitations/inviteCreation.routes.js'),
      import('../../invitations/invitesAccept.routes.js'),
    ])
  }, 60_000)

  beforeEach(async () => {
    seedWorld()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const team = async (uid: string) =>
    (await app.inject({ method: 'GET', url: '/orgs/o1/team', headers: as(uid) })).json() as Array<{
      uid: string
      isOwner: boolean
    }>
  const setRole = (by: string, uid: string, role: string) =>
    app.inject({
      method: 'PATCH',
      url: `/orgs/o1/members/${uid}`,
      headers: as(by),
      payload: { role },
    })
  const setBranch = (by: string, uid: string, branchId: string | null, branchRole?: string) =>
    app.inject({
      method: 'PATCH',
      url: `/orgs/o1/members/${uid}/branch`,
      headers: as(by),
      payload: { branchId, ...(branchRole ? { branchRole } : {}) },
    })
  const remove = (by: string, uid: string) =>
    app.inject({ method: 'DELETE', url: `/orgs/o1/members/${uid}`, headers: as(by) })
  const rename = (by: string, uid: string) =>
    app.inject({
      method: 'PATCH',
      url: `/orgs/o1/members/${uid}/display-name`,
      headers: as(by),
      payload: { orgDisplayName: 'X' },
    })

  describe('a branch admin', () => {
    it('sees only the people of their branch', async () => {
      expect((await team('ba')).map((m) => m.uid).sort()).toEqual(['ba', 't1'])
      expect(await team('hq2')).toHaveLength(6)
    })

    it('cannot touch head office or another branch', async () => {
      for (const res of [
        await setRole('ba', 'hq2', 'specialist'),
        await setRole('ba', 's0', 'org_admin'),
        await setRole('ba', 't2', 'org_admin'),
        await remove('ba', 'hq2'),
        await remove('ba', 't2'),
        await rename('ba', 'owner'),
      ]) {
        expect(res.statusCode).toBe(403)
        expect(res.json().code).toBe('other_branch')
      }
      expect(member('hq2')).toMatchObject({ role: 'org_admin', status: 'active' })
      expect(member('s0').role).toBe('specialist')
      expect(member('t2')).toMatchObject({ role: 'specialist', status: 'active' })
      expect(member('owner').orgDisplayName).toBeUndefined()
    })

    it('can make a teacher of their branch an admin of that same branch', async () => {
      const res = await setRole('ba', 't1', 'org_admin')
      expect(res.statusCode).toBe(200)
      expect(member('t1')).toMatchObject({
        role: 'org_admin',
        branchId: 'b1',
        branchRole: 'branch_admin',
      })
    })

    it('cannot move people between branches', async () => {
      expect((await setBranch('ba', 't1', null)).statusCode).toBe(403)
      expect(member('t1').branchId).toBe('b1')
    })

    it('invites people into their own branch only', async () => {
      const created = await app.inject({
        method: 'POST',
        url: '/orgs/o1/invites',
        headers: as('ba'),
        payload: { role: 'org_admin' },
      })
      expect(created.statusCode).toBe(200)
      const code = created.json().inviteCode as string
      expect(db.docs.get(`invites/${code}`)).toMatchObject({
        branchId: 'b1',
        branchRole: 'branch_admin',
      })
      // the in-memory store keeps plain data: give the expiry back its Firestore shape
      const invite = db.docs.get(`invites/${code}`) as Record<string, unknown>
      db.docs.set(`invites/${code}`, {
        ...invite,
        expiresAt: { toDate: () => new Date(Date.now() + 86_400_000) },
      })

      const accepted = await app.inject({
        method: 'POST',
        url: '/invites/accept',
        headers: as('newbie'),
        payload: { code },
      })
      expect(accepted.statusCode).toBe(200)
      expect(member('newbie')).toMatchObject({
        role: 'org_admin',
        branchId: 'b1',
        branchRole: 'branch_admin',
      })
    })

    it('a head-office invite still joins head office', async () => {
      const created = await app.inject({
        method: 'POST',
        url: '/orgs/o1/invites',
        headers: as('hq2'),
        payload: { role: 'specialist' },
      })
      const invite = db.docs.get(`invites/${created.json().inviteCode}`) as Record<string, unknown>
      expect(invite.branchId).toBeUndefined()
    })
  })

  describe('the owner', () => {
    it('is marked in the team list', async () => {
      const owners = (await team('hq2')).filter((m) => m.isOwner).map((m) => m.uid)
      expect(owners).toEqual(['owner'])
    })

    it('cannot be removed, demoted or moved to a branch — with a clear reason', async () => {
      for (const res of [
        await remove('hq2', 'owner'),
        await setRole('hq2', 'owner', 'specialist'),
        await setBranch('hq2', 'owner', 'b1', 'teacher'),
      ]) {
        expect(res.statusCode).toBe(400)
        expect(res.json().code).toBe('owner')
      }
      expect(member('owner')).toMatchObject({ role: 'org_admin', status: 'active' })
      expect(member('owner').branchId).toBeUndefined()
    })
  })

  describe('a branch title decides the role', () => {
    it('a finance manager is an admin of the branch, a teacher is a specialist', async () => {
      const res = await setBranch('hq2', 't2', 'b2', 'finance_manager')
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({ role: 'org_admin', branchRole: 'finance_manager' })
      expect(member('t2').role).toBe('org_admin')
      expect(db.docs.get('specialists/t2/organizations/o1')).toMatchObject({ role: 'org_admin' })

      await setBranch('hq2', 't2', 'b2', 'teacher')
      expect(member('t2').role).toBe('specialist')
    })

    it('an admissions manager is an admin too (leads are for admins)', async () => {
      await setBranch('hq2', 's0', 'b1', 'admissions_manager')
      expect(member('s0')).toMatchObject({ role: 'org_admin', branchId: 'b1' })
    })

    it('demoting a branch admin makes them a teacher, so the title stays true', async () => {
      const res = await setRole('hq2', 'ba', 'specialist')
      expect(res.json()).toMatchObject({ role: 'specialist', branchRole: 'teacher' })
      expect(member('ba')).toMatchObject({ role: 'specialist', branchRole: 'teacher' })
    })

    it('moving someone back to head office keeps their role', async () => {
      await setBranch('hq2', 'ba', null)
      expect(member('ba')).toMatchObject({ role: 'org_admin', branchId: null, branchRole: null })
    })

    it('an admin cannot move themselves to a branch', async () => {
      expect((await setBranch('hq2', 'hq2', 'b1', 'teacher')).statusCode).toBe(400)
    })
  })

  describe('getting back in', () => {
    it('someone an admin removed stays out, even with an old profile pointing here', async () => {
      expect((await remove('hq2', 's0')).statusCode).toBe(200)
      db.seed('specialists/s0', { fullName: 's0', orgId: 'o1' })
      expect((await team('s0')) as unknown).toMatchObject({ error: 'Member account is not active' })
    })

    it('a specialist whose member record is lost comes back as a specialist, not an admin', async () => {
      db.docs.delete(M('s0'))
      db.seed('specialists/s0', { fullName: 's0', orgId: 'o1', role: 'specialist' })
      const res = await app.inject({ method: 'GET', url: '/orgs/o1/team', headers: as('s0') })
      expect(res.statusCode).toBe(403)
      expect(member('s0').role).toBe('specialist')
    })
  })
})
