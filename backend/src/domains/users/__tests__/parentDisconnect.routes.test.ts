/**
 * A parent leaving an organization (POST /parent/organizations/:orgId/disconnect).
 *
 * Regression: the route used set(..., { merge: true }) with the shortened map of
 * linked organizations. Merging only adds and overwrites keys, so the organization
 * was never removed from the list the app reads, and the app always ended with
 * "Organization is still linked. Please try again." The in-memory Firestore below
 * merges the way the real one does, so that mistake cannot pass here.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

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
  return {
    default: {
      firestore: {
        FieldPath,
        FieldValue: { delete: () => DELETE, serverTimestamp: () => 'SERVER_TIMESTAMP' },
      },
    },
  }
})

const isPlainObject = (v: unknown): v is Doc =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Firestore's merge: keys are added or overwritten, never removed by omission. */
function deepMerge(target: Doc, source: Doc): Doc {
  const out: Doc = { ...target }
  for (const [key, value] of Object.entries(source)) {
    if (value === DELETE) delete out[key]
    else if (isPlainObject(value) && isPlainObject(out[key]))
      out[key] = deepMerge(out[key] as Doc, value)
    else out[key] = value
  }
  return out
}

function applyFieldPath(doc: Doc, segments: string[], value: unknown): Doc {
  const [head, ...tail] = segments
  const out: Doc = { ...doc }
  if (tail.length === 0) {
    if (value === DELETE) delete out[head]
    else out[head] = value
  } else {
    out[head] = applyFieldPath(isPlainObject(out[head]) ? (out[head] as Doc) : {}, tail, value)
  }
  return out
}

function docRef(path: string) {
  return {
    // A real snapshot hands out a copy: changing it must not change the stored document.
    get: async () => ({
      exists: store.has(path),
      data: () => (store.has(path) ? structuredClone(store.get(path)) : undefined),
    }),
    set: async (data: Doc, options?: { merge?: boolean }) => {
      store.set(path, options?.merge ? deepMerge(store.get(path) ?? {}, data) : { ...data })
    },
    update: async (...args: unknown[]) => {
      if (!store.has(path)) throw new Error(`NOT_FOUND: ${path}`)
      let doc = store.get(path)!
      for (let i = 0; i < args.length; i += 2) {
        const field = args[i] as { segments?: string[] } | string
        const segments = typeof field === 'string' ? field.split('.') : field.segments!
        doc = applyFieldPath(doc, segments, args[i + 1])
      }
      store.set(path, doc)
    },
    delete: async () => {
      store.delete(path)
    },
  }
}

const deleteCalls: string[] = []
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => ({
    doc: (path: string) => {
      const ref = docRef(path)
      return { ...ref, delete: async () => (deleteCalls.push(path), ref.delete()) }
    },
  }),
}))
vi.mock('../../../infrastructure/auth/rbac.js', () => ({ requireOrgMember: vi.fn() }))
// The roster side (children, groups) has its own tests; here the real profile cleanup
// (forgetOrgOnParent) runs against the in-memory Firestore above, so the merge
// semantics that caused the original bug stay covered.
const disconnectParentFromOrg = vi.fn()
vi.mock('../../children/children.service.js', async () => {
  const actual = await vi.importActual<typeof import('../../children/children.service.js')>(
    '../../children/children.service.js'
  )
  return {
    ...actual,
    disconnectParentFromOrg: (...args: unknown[]) => disconnectParentFromOrg(...args),
  }
})

import { parentsRoute } from '../parents.routes.js'
import { forgetOrgOnParent } from '../../children/children.service.js'

async function appFor(user: { uid: string } | null): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.addHook('onRequest', async (request) => {
    ;(request as unknown as { user: unknown }).user = user ?? undefined
  })
  await app.register(parentsRoute)
  await app.ready()
  return app
}

const linked = (orgId: string, orgName: string) => ({ orgId, orgName, joinedAt: '2026-01-01' })
const listedOrgIds = async (app: FastifyInstance) =>
  (await app.inject({ method: 'GET', url: '/parent/organizations' }))
    .json()
    .organizations.map((o: { orgId: string }) => o.orgId)

describe('POST /parent/organizations/:orgId/disconnect', () => {
  let app: FastifyInstance

  beforeEach(async () => {
    store.clear()
    deleteCalls.length = 0
    disconnectParentFromOrg
      .mockReset()
      .mockImplementation(async (db: never, orgId: string, uid: string) => {
        const { standalone } = await forgetOrgOnParent(db, orgId, uid)
        return { childrenUnlinked: 1, groupsUpdated: 0, standalone }
      })
    store.set('organizations/o1', { name: 'AlphaKids' })
    store.set('organizations/o2', { name: 'Umka' })
    store.set('users/u1', {
      linkedOrganizationsById: { o1: linked('o1', 'AlphaKids'), o2: linked('o2', 'Umka') },
      activeOrgId: 'o1',
      activeOrgName: 'AlphaKids',
      parent_mode: 'connected',
    })
    app = await appFor({ uid: 'u1' })
  })

  afterEach(async () => {
    await app.close()
  })

  it('removes the organization from the list the app reads, and keeps the others', async () => {
    expect(await listedOrgIds(app)).toEqual(['o1', 'o2'])

    const res = await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })

    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ ok: true, standalone: false })
    expect(await listedOrgIds(app)).toEqual(['o2'])
    expect(store.get('users/u1')?.linkedOrganizationsById).toEqual({ o2: linked('o2', 'Umka') })
  })

  it('clears the active organization when it is the one being left', async () => {
    await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })

    expect(store.get('users/u1')).toMatchObject({ activeOrgId: null, activeOrgName: null })
    // still has another organization, so stays in connected mode
    expect(store.get('users/u1')?.parent_mode).toBe('connected')
  })

  it('keeps the active organization when another one is left', async () => {
    await app.inject({ method: 'POST', url: '/parent/organizations/o2/disconnect' })

    expect(store.get('users/u1')).toMatchObject({ activeOrgId: 'o1', activeOrgName: 'AlphaKids' })
  })

  it('switches to standalone mode when the last organization is left', async () => {
    await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })
    const res = await app.inject({ method: 'POST', url: '/parent/organizations/o2/disconnect' })

    expect(res.json()).toEqual({ ok: true, standalone: true })
    expect(await listedOrgIds(app)).toEqual([])
    expect(store.get('users/u1')).toMatchObject({
      parent_mode: 'standalone',
      onboardingModeSelected: true,
    })
  })

  it('removes an entry that is keyed differently but belongs to the organization', async () => {
    store.set('users/u1', {
      linkedOrganizationsById: { legacyKey: linked('o1', 'AlphaKids') },
    })

    await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })

    expect(await listedOrgIds(app)).toEqual([])
  })

  it('leaves the organization in the roster too: children unlinked, legacy parent entry removed', async () => {
    store.set('organizations/o1/parents/u1', { name: 'Mama' })

    await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })

    expect(disconnectParentFromOrg).toHaveBeenCalledWith(expect.anything(), 'o1', 'u1', 'left')
    expect(deleteCalls).toContain('organizations/o1/parents/u1')
    expect(store.has('organizations/o1/parents/u1')).toBe(false)
  })

  it('is safe to repeat', async () => {
    await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })
    const again = await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })

    expect(again.statusCode).toBe(200)
    expect(await listedOrgIds(app)).toEqual(['o2'])
  })

  it('works for a parent whose profile document does not exist', async () => {
    store.delete('users/u1')

    const res = await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })

    expect(res.statusCode).toBe(200)
    expect(store.has('users/u1')).toBe(false)
  })

  it('does not touch the profile when the roster cleanup fails, and says so', async () => {
    disconnectParentFromOrg.mockRejectedValue(new Error('firestore down'))

    const res = await app.inject({ method: 'POST', url: '/parent/organizations/o1/disconnect' })

    expect(res.statusCode).toBe(500)
    expect(await listedOrgIds(app)).toEqual(['o1', 'o2'])
  })

  it('needs a signed-in parent', async () => {
    const anonymous = await appFor(null)

    const res = await anonymous.inject({
      method: 'POST',
      url: '/parent/organizations/o1/disconnect',
    })
    await anonymous.close()

    expect(res.statusCode).toBe(401)
  })
})
