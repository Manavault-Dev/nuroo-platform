import { beforeEach, describe, expect, it, vi } from 'vitest'

const recordUsefulAction = vi.fn()
vi.mock('../activity.js', () => ({ recordUsefulAction }))
vi.mock('../../../infrastructure/database/firebase.js', () => ({ getFirestore: () => 'db' }))

const { recordUsefulRequest, usefulKindOf } = await import('../usefulActions.js')

describe('usefulKindOf', () => {
  it.each([
    ['POST', '/v1/orgs/:orgId/children', 'child'],
    ['POST', '/v1/orgs/:orgId/children/:childId/notes', 'note'],
    ['POST', '/v1/orgs/:orgId/posts', 'post'],
    ['PUT', '/v1/orgs/:orgId/attendance/day', 'attendance'],
    ['POST', '/v1/orgs/:orgId/invoices/:invoiceId/payments', 'money'],
    ['POST', '/v1/orgs/:orgId/parent-invites', 'invite'],
    ['POST', '/api/parent/children/:childId/tasks/:taskId/complete', 'task_done'],
    ['PATCH', '/v1/orgs/:orgId/parent/children/:childId/tasks/:taskId/submit', 'task_done'],
    ['POST', '/api/conversations/:convId/messages', 'message'],
    ['POST', '/api/parent/ai/ask', 'ai'],
    ['POST', '/v1/marketplace/organizations/:orgId/bookings', 'signup'],
    ['POST', '/v1/invites/child/:token/accept', 'connect'],
  ])('%s %s → %s', (method, route, kind) => {
    expect(usefulKindOf(method, route)).toBe(kind)
  })

  it.each([
    ['GET', '/v1/orgs/:orgId/children'], // reading is not doing
    ['GET', '/v1/me'],
    ['DELETE', '/v1/orgs/:orgId/posts/:postId'],
    ['PUT', '/v1/orgs/:orgId/settings'],
    ['POST', '/v1/orgs/:orgId/children/:childId/notes/extra'], // anchored
    ['POST', undefined],
  ])('%s %s is not useful', (method, route) => {
    expect(usefulKindOf(method, route)).toBeNull()
  })
})

describe('recordUsefulRequest', () => {
  beforeEach(() => recordUsefulAction.mockReset())
  const call = (uid: string | undefined, status: number, method = 'POST') =>
    recordUsefulRequest(
      {
        user: uid ? { uid } : undefined,
        method,
        routeOptions: { url: '/v1/orgs/:orgId/posts' },
      } as never,
      { statusCode: status } as never
    )

  it('records a signed-in successful useful request', async () => {
    await call('u1', 201)
    expect(recordUsefulAction).toHaveBeenCalledWith('db', 'u1', 'post')
  })

  it('skips failures, anonymous requests and reads', async () => {
    await call('u1', 400)
    await call(undefined, 201)
    await call('u1', 200, 'GET')
    expect(recordUsefulAction).not.toHaveBeenCalled()
  })
})
