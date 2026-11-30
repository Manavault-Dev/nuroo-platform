/**
 * GET /invites/child/:token records WHERE a parent looked at the invite (web page
 * or app) for the Pulse funnel — only when told which surface, only for live invites.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

type Doc = Record<string, unknown>
let docs: Record<string, Doc | undefined> = {}
const updates: Array<{ path: string; data: Record<string, unknown> }> = []
let updateFails = false

vi.mock('firebase-admin', () => ({
  default: {
    firestore: {
      Timestamp: { now: () => ({ __now: true }) },
      FieldValue: { increment: (n: number) => ({ __increment: n }) },
    },
  },
}))
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({
    doc: (path: string) => ({
      get: async () => ({ exists: docs[path] !== undefined, data: () => docs[path] }),
      update: async (data: Record<string, unknown>) => {
        if (updateFails) throw new Error('write failed')
        updates.push({ path, data })
      },
    }),
  }),
}))
vi.mock('../../../infrastructure/auth/rbac.js', () => ({ requireOrgMember: vi.fn() }))

import { childInvitesRoute } from '../childInvites.routes.js'

describe('GET /invites/child/:token — open tracking', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    updates.length = 0
    updateFails = false
    docs = {
      'organizations/o1': { name: 'AlphaKids' },
      'childInvites/T1': { orgId: 'o1', childId: 'c1', childName: 'Айдана', status: 'pending' },
    }
    app = Fastify({ logger: false })
    await app.register(childInvitesRoute)
    await app.ready()
  })

  afterEach(async () => {
    await app.close()
  })

  it('records nothing when the caller does not say where it is looking from', async () => {
    const res = await app.inject({ method: 'GET', url: '/invites/child/T1' })

    expect(res.statusCode).toBe(200)
    expect(updates).toEqual([])
  })

  it.each([
    ['web', 'webOpened'],
    ['app', 'appOpened'],
  ])('records a %s open: first-seen time and a counter', async (via, field) => {
    const res = await app.inject({ method: 'GET', url: `/invites/child/T1?via=${via}` })

    expect(res.statusCode).toBe(200)
    expect(updates).toHaveLength(1)
    expect(updates[0].path).toBe('childInvites/T1')
    expect(updates[0].data[`${field}At`]).toEqual({ __now: true })
    expect(updates[0].data[`${field}Count`]).toEqual({ __increment: 1 })
  })

  it('keeps the first-seen time on later opens', async () => {
    const first = { seconds: 111 }
    docs['childInvites/T1'] = { ...docs['childInvites/T1'], webOpenedAt: first }

    await app.inject({ method: 'GET', url: '/invites/child/T1?via=web' })

    expect(updates[0].data.webOpenedAt).toBe(first)
  })

  it('does not record opens of invites that are already used or replaced', async () => {
    docs['childInvites/T1'] = { ...docs['childInvites/T1'], status: 'claimed' }
    await app.inject({ method: 'GET', url: '/invites/child/T1?via=web' })

    docs['childInvites/T2'] = { orgId: 'o1', childId: 'c2', status: 'revoked' }
    const revoked = await app.inject({ method: 'GET', url: '/invites/child/T2?via=web' })

    expect(revoked.statusCode).toBe(404)
    expect(updates).toEqual([])
  })

  it('never records for an unknown token', async () => {
    const res = await app.inject({ method: 'GET', url: '/invites/child/NOPE?via=web' })

    expect(res.statusCode).toBe(404)
    expect(updates).toEqual([])
  })

  it('still serves the page when the bookkeeping write fails', async () => {
    updateFails = true

    const res = await app.inject({ method: 'GET', url: '/invites/child/T1?via=web' })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ ok: true, orgName: 'AlphaKids', childName: 'Айдана' })
  })

  it('rejects an unknown surface', async () => {
    const res = await app.inject({ method: 'GET', url: '/invites/child/T1?via=sms' })

    expect(res.statusCode).toBe(400)
  })
})
