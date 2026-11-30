import { describe, it, expect } from 'vitest'

import {
  assessOrgHealth,
  computePulse,
  INVITE_GRACE_DAYS,
  QUIET_DAYS,
  REQUEST_GRACE_DAYS,
  SETUP_GRACE_DAYS,
  type PulseInputs,
} from '../orgPulse.service.js'

const DAY = 86_400_000
const NOW = new Date('2026-11-30T12:00:00Z')
const ago = (days: number) => new Date(NOW.getTime() - days * DAY)

const facts = (over: Partial<Parameters<typeof assessOrgHealth>[0]> = {}) => ({
  now: NOW.getTime(),
  orgCreatedAt: ago(30),
  children: 10,
  connected: 6,
  invitesSent: 10,
  invitesClaimed: 6,
  firstInviteAt: ago(20),
  lastPostAt: ago(2),
  oldestPendingRequestAt: null as Date | null,
  ...over,
})

describe('assessOrgHealth', () => {
  it('is healthy when families are connected and the organization is posting', () => {
    expect(assessOrgHealth(facts())).toEqual({ health: 'healthy', reason: 'Всё в порядке' })
  })

  it('treats an organization with no children as new during setup, at risk after', () => {
    const fresh = assessOrgHealth(facts({ children: 0, orgCreatedAt: ago(SETUP_GRACE_DAYS - 1) }))
    const stale = assessOrgHealth(facts({ children: 0, orgCreatedAt: ago(SETUP_GRACE_DAYS) }))

    expect(fresh.health).toBe('new')
    expect(stale).toEqual({ health: 'risk', reason: 'Не добавили ни одного ребёнка' })
  })

  it('warns when children exist but nobody was invited', () => {
    const r = assessOrgHealth(facts({ invitesSent: 0, connected: 0, invitesClaimed: 0 }))

    expect(r).toEqual({ health: 'warning', reason: 'Дети добавлены, приглашений нет' })
  })

  it('flags invites that were sent but never claimed once the grace period passes', () => {
    const stuck = facts({
      invitesSent: 5,
      invitesClaimed: 0,
      connected: 0,
      firstInviteAt: ago(INVITE_GRACE_DAYS),
    })

    expect(assessOrgHealth(stuck)).toEqual({ health: 'risk', reason: 'Родители не подключились' })
    // ...but not right after sending, and not for just one or two invites
    expect(assessOrgHealth({ ...stuck, firstInviteAt: ago(1) }).health).not.toBe('risk')
    expect(assessOrgHealth({ ...stuck, invitesSent: 2 }).health).not.toBe('risk')
  })

  it('warns when connected families get no posts for a long time or ever', () => {
    expect(assessOrgHealth(facts({ lastPostAt: ago(QUIET_DAYS) }))).toEqual({
      health: 'warning',
      reason: `Нет публикаций ${QUIET_DAYS}+ дней`,
    })
    expect(assessOrgHealth(facts({ lastPostAt: null }))).toEqual({
      health: 'warning',
      reason: 'Публикаций пока нет',
    })
    expect(assessOrgHealth(facts({ lastPostAt: ago(QUIET_DAYS - 1) })).health).toBe('healthy')
  })

  it('flags parents who have waited for an answer, ahead of everything else', () => {
    const waiting = assessOrgHealth(facts({ oldestPendingRequestAt: ago(REQUEST_GRACE_DAYS) }))
    const justArrived = assessOrgHealth(facts({ oldestPendingRequestAt: ago(0.5) }))
    const evenWithoutChildren = assessOrgHealth(
      facts({ children: 0, orgCreatedAt: ago(30), oldestPendingRequestAt: ago(3) })
    )

    expect(waiting).toEqual({ health: 'warning', reason: 'Заявки родителей ждут решения' })
    expect(justArrived.health).toBe('healthy')
    expect(evenWithoutChildren.reason).toBe('Заявки родителей ждут решения')
  })

  it('does not nag about posts when no parent is connected yet', () => {
    const r = assessOrgHealth(
      facts({ connected: 0, invitesClaimed: 0, invitesSent: 2, lastPostAt: null })
    )

    expect(r.health).toBe('healthy')
  })
})

function inputs(over: Partial<PulseInputs> = {}): PulseInputs {
  return { orgs: [], children: [], invites: [], posts: [], joinRequests: [], ...over }
}

describe('computePulse', () => {
  it('returns zeros and no rows for an empty platform', () => {
    const report = computePulse(inputs(), NOW, 7)

    expect(report.totals).toEqual({
      organizations: 0,
      activeOrganizations: 0,
      children: 0,
      connectedParents: 0,
      invitesSent: 0,
      invitesClaimed: 0,
      waitingRequests: 0,
    })
    expect(report.funnel).toEqual({ created: 0, opened: 0, claimed: 0, pendingReview: 0 })
    expect(report.orgs).toEqual([])
  })

  it('counts this period and the previous one separately', () => {
    const report = computePulse(
      inputs({
        orgs: [
          { id: 'a', name: 'A', createdAt: ago(3) },
          { id: 'b', name: 'B', createdAt: ago(10) },
          { id: 'c', name: 'C', createdAt: ago(40) },
        ],
        children: [
          { orgId: 'a', createdAt: ago(1), connected: false },
          { orgId: 'a', createdAt: ago(9), connected: false },
          { orgId: 'a', createdAt: ago(9), connected: true },
        ],
        posts: [
          { orgId: 'a', createdAt: ago(2) },
          { orgId: 'a', createdAt: ago(12) },
        ],
      }),
      NOW,
      7
    )

    expect(report.period).toMatchObject({ newOrganizations: 1, newChildren: 1, postsPublished: 1 })
    expect(report.previous).toMatchObject({
      newOrganizations: 1,
      newChildren: 2,
      postsPublished: 1,
    })
  })

  it('builds the invite funnel from invites created in the window', () => {
    const base = { orgId: 'a', claimedAt: null, openedAt: null }
    const report = computePulse(
      inputs({
        orgs: [{ id: 'a', name: 'A', createdAt: ago(30) }],
        invites: [
          { ...base, status: 'pending', createdAt: ago(2) }, // sent only
          { ...base, status: 'pending', createdAt: ago(2), openedAt: ago(1) }, // opened
          { ...base, status: 'claimed', createdAt: ago(3), claimedAt: ago(1) }, // connected
          { ...base, status: 'pending_review', createdAt: ago(3) }, // waiting for the organization
          { ...base, status: 'revoked', createdAt: ago(3) }, // replaced — never counted
          { ...base, status: 'pending', createdAt: ago(20) }, // older than the window
        ],
      }),
      NOW,
      7
    )

    expect(report.funnel).toEqual({ created: 4, opened: 3, claimed: 1, pendingReview: 1 })
    expect(report.totals.invitesSent).toBe(5)
    expect(report.period.invitesClaimed).toBe(1)
  })

  it('counts a claimed invite as opened even when opens were not recorded', () => {
    const report = computePulse(
      inputs({
        orgs: [{ id: 'a', name: 'A', createdAt: ago(30) }],
        invites: [
          { orgId: 'a', status: 'claimed', createdAt: ago(1), claimedAt: ago(0), openedAt: null },
        ],
      }),
      NOW,
      7
    )

    expect(report.funnel.opened).toBe(1)
  })

  it('counts parents connected through the group link per period, and those still waiting', () => {
    const report = computePulse(
      inputs({
        orgs: [
          { id: 'a', name: 'A', createdAt: ago(30) },
          { id: 'b', name: 'B', createdAt: ago(30) },
        ],
        joinRequests: [
          { orgId: 'a', status: 'approved', createdAt: ago(3), decidedAt: ago(3) }, // this period
          { orgId: 'a', status: 'approved', createdAt: ago(9), decidedAt: ago(9) }, // previous period
          { orgId: 'a', status: 'rejected', createdAt: ago(2), decidedAt: ago(1) }, // never counted
          { orgId: 'a', status: 'pending', createdAt: ago(4), decidedAt: null },
          { orgId: 'b', status: 'pending', createdAt: ago(1), decidedAt: null },
          { orgId: 'gone', status: 'pending', createdAt: ago(1), decidedAt: null }, // not a customer
        ],
      }),
      NOW,
      7
    )

    expect(report.period.parentsJoinedByLink).toBe(1)
    expect(report.previous.parentsJoinedByLink).toBe(1)
    expect(report.totals.waitingRequests).toBe(2)
    expect(report.orgs.find((o) => o.orgId === 'a')).toMatchObject({
      waitingRequests: 1,
      health: 'warning',
      reason: 'Заявки родителей ждут решения',
    })
    expect(report.orgs.find((o) => o.orgId === 'b')?.waitingRequests).toBe(1)
  })

  it('treats only organizations that posted in the last 7 days as active', () => {
    const report = computePulse(
      inputs({
        orgs: [
          { id: 'a', name: 'A', createdAt: ago(30) },
          { id: 'b', name: 'B', createdAt: ago(30) },
        ],
        posts: [
          { orgId: 'a', createdAt: ago(6) },
          { orgId: 'b', createdAt: ago(8) },
        ],
      }),
      NOW,
      30
    )

    expect(report.totals.activeOrganizations).toBe(1)
  })

  it('lists organizations most worrying first, then by name', () => {
    const child = (orgId: string, connected: boolean) => ({ orgId, createdAt: ago(20), connected })
    const report = computePulse(
      inputs({
        orgs: [
          { id: 'ok', name: 'Я здоров', createdAt: ago(30) },
          { id: 'bad', name: 'Я в беде', createdAt: ago(30) }, // no children → risk
          { id: 'new', name: 'Новичок', createdAt: ago(1) }, // no children, just started
          { id: 'warn', name: 'Я тише', createdAt: ago(30) }, // children, no invites → warning
        ],
        children: [child('ok', true), child('warn', false)],
        invites: [
          { orgId: 'ok', status: 'claimed', createdAt: ago(10), claimedAt: ago(9), openedAt: null },
        ],
        posts: [{ orgId: 'ok', createdAt: ago(1) }],
      }),
      NOW,
      7
    )

    expect(report.orgs.map((o) => [o.name, o.health])).toEqual([
      ['Я в беде', 'risk'],
      ['Я тише', 'warning'],
      ['Новичок', 'new'],
      ['Я здоров', 'healthy'],
    ])
  })

  it('reports per-organization figures', () => {
    const report = computePulse(
      inputs({
        orgs: [{ id: 'a', name: 'A', createdAt: ago(30) }],
        children: [
          { orgId: 'a', createdAt: ago(20), connected: true },
          { orgId: 'a', createdAt: ago(20), connected: false },
        ],
        invites: [
          { orgId: 'a', status: 'claimed', createdAt: ago(10), claimedAt: ago(9), openedAt: null },
          { orgId: 'a', status: 'pending', createdAt: ago(10), claimedAt: null, openedAt: null },
        ],
        posts: [
          { orgId: 'a', createdAt: ago(2) },
          { orgId: 'a', createdAt: ago(20) },
        ],
      }),
      NOW,
      7
    )

    expect(report.orgs[0]).toMatchObject({
      orgId: 'a',
      children: 2,
      connectedParents: 1,
      invitesSent: 2,
      invitesClaimed: 1,
      postsInWindow: 1,
      lastPostAt: ago(2).toISOString(),
    })
  })
})
