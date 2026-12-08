import { describe, expect, it } from 'vitest'

import {
  computeSegments,
  findTests,
  testReasonOfUser,
  type SegmentOrg,
  type SegmentUser,
  type TestConfig,
} from '../segments.js'

const NONE: TestConfig = { orgIds: [], emails: [] }
const user = (uid: string, extra: Partial<SegmentUser> = {}): SegmentUser => ({
  uid,
  email: `${uid}@mail.kg`,
  staff: false,
  admin: false,
  demo: false,
  blocked: false,
  hasChild: false,
  ...extra,
})
const org = (id: string, extra: Partial<SegmentOrg> = {}): SegmentOrg => ({
  id,
  name: `Центр ${id}`,
  status: null,
  hasOwner: true,
  memberUids: ['owner'],
  realChildren: 0,
  parentUids: [],
  invitesSent: 0,
  paid: false,
  ...extra,
})
const segments = (users: SegmentUser[], orgs: SegmentOrg[], config = NONE) =>
  computeSegments(users, orgs, findTests(users, orgs, config))

describe('test accounts', () => {
  it.each([
    [{ admin: true }, 'admin'],
    [{ demo: true }, 'demo'],
    [{ blocked: true }, 'blocked'],
    [{ email: 'founder@usenuroo.com' }, 'domain'],
    [{ email: 'parent1@demo.nuroo.app' }, 'domain'],
    [{ email: 'a@test.com' }, 'domain'],
    [{ email: 'x@srv1.mail-tester.com' }, 'domain'],
    [{ email: 'Me@Mail.kg' }, 'marked'],
    [{ email: 'mom@gmail.com' }, null],
    [{ email: 'a@contest.com' }, null], // not the same domain
  ])('%o → %s', (extra, reason) => {
    expect(testReasonOfUser(user('u', extra), { orgIds: [], emails: ['me@mail.kg'] })).toBe(reason)
  })

  it('treats an organization as test when marked, named so or run only by the team', () => {
    const users = [user('team', { email: 'ops@usenuroo.com', staff: true }), user('owner')]
    const found = findTests(
      users,
      [
        org('marked'),
        org('named', { name: 'Тест центр' }),
        org('word', { name: 'Testosterone Gym' }), // not a word on its own
        org('teamOnly', { memberUids: ['team'] }),
        org('mixed', { memberUids: ['team', 'owner'] }),
      ],
      { orgIds: ['marked'], emails: [] }
    )
    expect(found.testOrgs.map((o) => [o.id, o.reason])).toEqual([
      ['marked', 'marked'],
      ['named', 'name'],
      ['teamOnly', 'team_only'],
    ])
  })
})

describe('organization funnel', () => {
  it('puts each organization at its stage, each stage inside the one before', () => {
    const s = segments(
      [user('p1'), user('p2'), user('demo', { demo: true })],
      [
        org('card', { status: 'unclaimed', hasOwner: false, memberUids: [] }),
        org('claim', { status: 'pending_verification' }),
        org('fresh'), // registered and did nothing
        org('invited', { invitesSent: 2 }),
        org('team', { memberUids: ['owner', 'colleague'] }),
        org('demoOnly', { realChildren: 3, parentUids: ['demo'] }), // only a demo parent
        org('live', { realChildren: 5, parentUids: ['p1', 'p2'], paid: true }),
        org('paidEarly', { paid: true }),
      ]
    )
    expect(s.orgs).toEqual({
      imported: 1,
      awaitingClaim: 1,
      confirmed: 6,
      onboarding: 4,
      activated: 1,
      paid: 2,
      test: 0,
    })
  })
})

describe('parent funnel', () => {
  it('splits parents by child and by a real centre, leaving staff and tests out', () => {
    const s = segments(
      [
        user('alone'),
        user('ownChild', { hasChild: true }),
        user('linked'),
        user('linkedDemoOrg'),
        user('staff', { staff: true }),
        user('demo', { demo: true }),
        user('team', { email: 'qa@usenuroo.com' }),
      ],
      [
        org('live', { realChildren: 1, parentUids: ['linked', 'demo'] }),
        org('demo', { name: 'Demo center', realChildren: 1, parentUids: ['linkedDemoOrg'] }),
      ]
    )
    expect(s.parents).toEqual({
      total: 4,
      withoutChild: 2,
      withChild: 2,
      connected: 1,
      test: 2,
    })
    expect(s.testAccounts.map((a) => a.uid).sort()).toEqual(['demo', 'team'])
  })
})
