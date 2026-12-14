/**
 * Attendance in the parent's feed: who gets it, and what it says.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { FakeDb } from '../../orgPosts/__tests__/fakeFirestore.js'
import { attendanceTime, lastDays } from '../attendanceFeed.js'

const db = new FakeDb()

vi.mock('../../../config/index.js', () => ({ config: { PLATFORM_ADMIN_SECRET: '' } }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => db }))
vi.mock('../../../modules/notifications/index.js', () => ({ dispatch: vi.fn() }))

const ORG = 'o1'
// 14:15 in Bishkek on 14 December 2026
const NOW = new Date('2026-12-14T08:15:00Z')

function mark(date: string, childId: string, status: string, markedAt: Date) {
  db.seed(`organizations/${ORG}/attendance/${date}_${childId}`, {
    childId,
    date,
    status,
    note: 'staff only',
    markedBy: 'spec1',
    markedAt,
  })
}

function seedWorld() {
  db.docs.clear()
  db.seed(`organizations/${ORG}`, { name: 'Center' })
  db.seed(`organizations/${ORG}/members/spec1`, { role: 'specialist', status: 'active' })
  db.seed(`organizations/${ORG}/children/c1`, { assigned: true, parentUserId: 'p1' })
  db.seed(`organizations/${ORG}/children/c2`, { assigned: true, parentUserId: 'p2' })

  mark('2026-12-14', 'c1', 'absent', NOW)
  // entered today, about three days ago
  mark('2026-12-11', 'c1', 'late', NOW)
  mark('2026-11-01', 'c1', 'present', new Date('2026-11-01T05:00:00Z')) // too old
  mark('2026-12-14', 'c2', 'present', NOW) // another family
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    const uid = request.headers['x-test-uid'] as string | undefined
    if (uid)
      (request as unknown as { user: unknown }).user = { uid, email: `${uid}@x.test`, claims: {} }
  })
  const { activityRoute } = await import('../activity.routes.js')
  await app.register(activityRoute)
  await app.ready()
  return app
}

let app: FastifyInstance

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  seedWorld()
  app = await buildApp()
})

afterEach(async () => {
  await app.close()
  vi.useRealTimers()
})

const feed = (uid: string, childId: string, query = '?include=attendance') =>
  app.inject({
    method: 'GET',
    url: `/orgs/${ORG}/children/${childId}/feed${query}`,
    headers: { 'x-test-uid': uid },
  })

describe('attendance in the parent feed', () => {
  it("gives a parent their own child's recent marks, newest first", async () => {
    const res = await feed('p1', 'c1')

    expect(res.statusCode).toBe(200)
    expect(res.json().items).toMatchObject([
      {
        type: 'attendance',
        metadata: { date: '2026-12-14', status: 'absent' },
        createdAt: NOW.toISOString(),
      },
      {
        type: 'attendance',
        metadata: { date: '2026-12-11', status: 'late' },
        createdAt: '2026-12-11T06:00:00.000Z',
      },
    ])
  })

  it('never sends the staff note or who marked', async () => {
    const res = await feed('p1', 'c1')

    expect(res.body).not.toContain('staff only')
    expect(res.body).not.toContain('spec1')
  })

  it('leaves the feed unchanged for app versions that do not ask', async () => {
    const res = await feed('p1', 'c1', '')

    expect(res.json().items).toEqual([])
  })

  it('refuses the child of another family', async () => {
    const res = await feed('p1', 'c2')

    expect(res.statusCode).toBe(403)
    expect(res.body).not.toContain('attendance_')
  })

  it('stops at disconnect, even while the record still names the parent', async () => {
    db.seed(`organizations/${ORG}/children/c1`, { assigned: false, parentUserId: 'p1' })

    const res = await feed('p1', 'c1')

    expect(res.json().items).toEqual([])
  })

  it('adds nothing to the staff view of the feed', async () => {
    const res = await feed('spec1', 'c1')

    expect(res.statusCode).toBe(200)
    expect(res.json().items).toEqual([])
  })
})

describe('attendance time', () => {
  it('keeps the real time of a mark made on its own day', () => {
    expect(attendanceTime('2026-12-14', NOW)).toEqual(NOW)
  })

  it('puts a later correction on the day it is about', () => {
    expect(attendanceTime('2026-12-13', NOW).toISOString()).toBe('2026-12-13T06:00:00.000Z')
  })

  it('counts days backwards across a month', () => {
    expect(lastDays('2026-12-02', 3)).toEqual(['2026-12-02', '2026-12-01', '2026-11-30'])
  })
})
