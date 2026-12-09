/**
 * GET /parent/children — one account, the whole family: the child filled in at sign-up
 * and every child the centres connected to this parent, each child once.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from '../../orgPosts/__tests__/fakeFirestore.js'
import { mergeFamily, type ChildSighting } from '../parentFamily.routes.js'

const db = new FakeDb()

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    const uid = request.headers['x-test-uid'] as string | undefined
    if (uid)
      (request as unknown as { user: unknown }).user = { uid, email: `${uid}@x.test`, claims: {} }
  })
  const { parentFamilyRoute } = await import('../parentFamily.routes.js')
  await app.register(parentFamilyRoute)
  await app.ready()
  return app
}

const as = (uid: string) => ({ 'x-test-uid': uid })

function seedFamily() {
  db.docs.clear()
  // the mother signed up with Айлин, then two centres connected her children
  db.seed('users/mom', {
    name: 'Айлин',
    linkedOrganizationsById: { o1: { orgId: 'o1' }, o2: { orgId: 'o2' } },
    activeOrgId: 'o1',
  })
  db.seed('organizations/o1', { name: 'Солнышко' })
  db.seed('organizations/o2', { name: 'Логопед Плюс' })
  // centre 1 added Айлин under its own id, with a surname and a birthday, and Тимур
  db.seed('organizations/o1/children/k1', {
    assigned: true,
    parentUserId: 'mom',
    name: 'Айлин Асанова',
  })
  db.seed('children/k1', { name: 'Айлин Асанова', dateOfBirth: '2020-03-14' })
  db.seed('organizations/o1/children/k2', { assigned: true, parentUserId: 'mom', name: 'Тимур' })
  // the centre archived a third record; another family's child sits next to them
  db.seed('organizations/o1/children/k3', {
    assigned: false,
    archived: { parentUserId: 'mom' },
    parentUserId: 'mom',
    name: 'Старый',
  })
  db.seed('organizations/o1/children/x1', { assigned: true, parentUserId: 'other', name: 'Чужой' })
  // centre 2 knows Тимур too, under its own id
  db.seed('organizations/o2/children/t9', { assigned: true, parentUserId: 'mom', name: 'Тимур' })
}

describe('the family list', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    seedFamily()
    app = await buildApp()
  })
  afterEach(async () => {
    await app.close()
  })

  const family = async (uid: string) =>
    (await app.inject({ method: 'GET', url: '/parent/children', headers: as(uid) })).json()

  it('shows each child once, with every centre and the id each centre uses', async () => {
    const res = await family('mom')
    expect(res.children).toEqual([
      {
        id: 'mom',
        name: 'Айлин Асанова',
        dateOfBirth: '2020-03-14',
        photoUrl: null,
        homeProfile: true,
        centres: [{ orgId: 'o1', orgName: 'Солнышко', childId: 'k1' }],
      },
      {
        id: 'k2',
        name: 'Тимур',
        dateOfBirth: null,
        photoUrl: null,
        homeProfile: false,
        centres: [
          { orgId: 'o1', orgName: 'Солнышко', childId: 'k2' },
          { orgId: 'o2', orgName: 'Логопед Плюс', childId: 't9' },
        ],
      },
    ])
  })

  it('never shows another family’s child or one the centre archived', async () => {
    const ids = (await family('mom')).children.flatMap(
      (c: { centres: Array<{ childId: string }> }) => c.centres.map((x) => x.childId)
    )
    expect(ids).not.toContain('x1')
    expect(ids).not.toContain('k3')
  })

  it('a centre the parent left is not in the list', async () => {
    db.seed('users/mom', { name: 'Айлин', linkedOrganizationsById: { o2: { orgId: 'o2' } } })
    const res = await family('mom')
    expect(res.children.map((c: { name: string }) => c.name)).toEqual(['Айлин', 'Тимур'])
  })

  it('a parent who only signed up has their one child', async () => {
    db.seed('users/solo', { name: 'Мирлан' })
    expect((await family('solo')).children).toEqual([
      {
        id: 'solo',
        name: 'Мирлан',
        dateOfBirth: null,
        photoUrl: null,
        homeProfile: true,
        centres: [],
      },
    ])
  })

  it('an account with no child yet gets an empty list, and strangers are refused', async () => {
    db.seed('users/new', {})
    expect((await family('new')).children).toEqual([])
    const anon = await app.inject({ method: 'GET', url: '/parent/children' })
    expect(anon.statusCode).toBe(401)
  })
})

describe('mergeFamily', () => {
  const at = (id: string, name: string, dateOfBirth: string | null = null): ChildSighting => ({
    id,
    name,
    dateOfBirth,
    photoUrl: null,
    centre: { orgId: 'o', orgName: 'O', childId: id },
  })

  it('keeps two children with the same first name apart when their birthdays differ', () => {
    const merged = mergeFamily(null, [at('a', 'Али', '2019-01-01'), at('b', 'Али', '2021-05-05')])
    expect(merged).toHaveLength(2)
  })

  it('matches names regardless of case, spaces and ё/е', () => {
    const merged = mergeFamily(null, [at('a', '  Алёна '), at('b', 'алена Иванова')])
    expect(merged).toHaveLength(1)
    expect(merged[0].name).toBe('алена Иванова')
  })

  it('a record without a name is never merged into another child', () => {
    expect(mergeFamily(null, [at('a', ''), at('b', '')])).toHaveLength(2)
  })
})
