import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---------------------------------------------------------------------------
// Mocks — declared before the imports that use them
// ---------------------------------------------------------------------------
const mockGetUser = vi.fn()
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({ getUser: mockGetUser }),
}))

const mockSend = vi.fn()
vi.mock('../../../modules/email/resend.provider.js', () => ({
  getEmailProvider: () => ({ send: mockSend }),
}))

vi.mock('../../../modules/email/email.templates.js', () => ({
  trialEndingTemplate: (data: { daysRemaining: number }) => ({
    subject: `ending-${data.daysRemaining}`,
    html: '<p>ending</p>',
  }),
  trialEndedTemplate: () => ({ subject: 'ended', html: '<p>ended</p>' }),
}))

const mockGetEarlyAccess = vi.fn()
const mockGetPlatformEarlyAccess = vi.fn()
vi.mock('../../payments/earlyAccess.service.js', () => ({
  getEarlyAccess: (...args: unknown[]) => mockGetEarlyAccess(...args),
  getPlatformEarlyAccess: () => mockGetPlatformEarlyAccess(),
}))

const mockGetFirestore = vi.fn()
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getFirestore: () => mockGetFirestore(),
}))

// ---------------------------------------------------------------------------
// Imports after mocks
// ---------------------------------------------------------------------------
import admin from 'firebase-admin'
import {
  runEarlyAccessReminderScan,
  runTrialNotificationScan,
} from '../trialNotifications.routes.js'

function makeTimestamp(date: Date): admin.firestore.Timestamp {
  return { toDate: () => date } as unknown as admin.firestore.Timestamp
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
}

interface FakeOrg {
  id: string
  name?: string
  createdBy?: string
  billingExtra?: Record<string, unknown>
  trialEndsAt: Date
}

function makeMockDb(orgs: FakeOrg[]) {
  const docRefs = new Map<string, { set: ReturnType<typeof vi.fn> }>()

  const docs = orgs.map((org) => {
    const setSpy = vi.fn().mockResolvedValue(undefined)
    docRefs.set(org.id, { set: setSpy })
    return {
      id: org.id,
      ref: { set: setSpy },
      data: () => ({
        name: org.name ?? org.id,
        createdBy: org.createdBy,
        billing: {
          status: 'trialing',
          trialEndsAt: makeTimestamp(org.trialEndsAt),
          ...org.billingExtra,
        },
      }),
    }
  })

  const where = vi.fn().mockReturnValue({
    get: vi.fn().mockResolvedValue({ size: docs.length, docs }),
  })

  // resolveOrgAdminContact() also reads specialists/{uid} for the admin's
  // display name — not present here, which is fine, it just falls back to
  // deriving the name from the email.
  const doc = vi.fn().mockReturnValue({
    get: vi.fn().mockResolvedValue({ exists: false }),
  })

  return {
    db: { collection: vi.fn().mockReturnValue({ where }), doc },
    docRefs,
  }
}

const nullLogger = { error: vi.fn() } as unknown as import('fastify').FastifyBaseLogger

beforeEach(() => {
  vi.clearAllMocks()
  mockGetUser.mockResolvedValue({ email: 'admin@example.com' })
  mockSend.mockResolvedValue(undefined)
  mockGetEarlyAccess.mockResolvedValue({ active: false, scope: null, endsAt: null })
  mockGetPlatformEarlyAccess.mockResolvedValue({ active: false, endsAt: null })
})

describe('runTrialNotificationScan', () => {
  it('sends the "ending soon" email once when within the reminder window and not yet notified', async () => {
    const { db, docRefs } = makeMockDb([
      { id: 'org1', createdBy: 'uid1', trialEndsAt: daysFromNow(3) },
    ])
    mockGetFirestore.mockReturnValue(db)

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.endingSoonSent).toBe(1)
    expect(result.endedSent).toBe(0)
    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'admin@example.com', subject: 'ending-3' })
    )
    expect(docRefs.get('org1')!.set).toHaveBeenCalledWith(
      { billing: { trialEndingNotifiedAt: expect.anything() } },
      { merge: true }
    )
  })

  it('does not re-send the "ending soon" email if already notified', async () => {
    const { db } = makeMockDb([
      {
        id: 'org1',
        createdBy: 'uid1',
        trialEndsAt: daysFromNow(2),
        billingExtra: { trialEndingNotifiedAt: makeTimestamp(new Date()) },
      },
    ])
    mockGetFirestore.mockReturnValue(db)

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.endingSoonSent).toBe(0)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('sends the "ended" email once the trial has actually expired', async () => {
    const { db, docRefs } = makeMockDb([
      { id: 'org1', createdBy: 'uid1', trialEndsAt: daysFromNow(-1) },
    ])
    mockGetFirestore.mockReturnValue(db)

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.endedSent).toBe(1)
    expect(result.endingSoonSent).toBe(0)
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'admin@example.com', subject: 'ended' })
    )
    expect(docRefs.get('org1')!.set).toHaveBeenCalledWith(
      { billing: { trialEndedNotifiedAt: expect.anything() } },
      { merge: true }
    )
  })

  it('does not re-send the "ended" email if already notified', async () => {
    const { db } = makeMockDb([
      {
        id: 'org1',
        createdBy: 'uid1',
        trialEndsAt: daysFromNow(-5),
        billingExtra: { trialEndedNotifiedAt: makeTimestamp(new Date()) },
      },
    ])
    mockGetFirestore.mockReturnValue(db)

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.endedSent).toBe(0)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('does nothing for orgs whose trial is not near expiry', async () => {
    const { db } = makeMockDb([{ id: 'org1', createdBy: 'uid1', trialEndsAt: daysFromNow(20) }])
    mockGetFirestore.mockReturnValue(db)

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.endingSoonSent).toBe(0)
    expect(result.endedSent).toBe(0)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('skips orgs with no resolvable admin contact instead of throwing', async () => {
    const { db } = makeMockDb([{ id: 'org1', trialEndsAt: daysFromNow(1) }]) // no createdBy
    mockGetFirestore.mockReturnValue(db)

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.skippedNoContact).toBe(1)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('counts a failed send as an error and continues scanning the rest', async () => {
    const { db } = makeMockDb([
      { id: 'org1', createdBy: 'uid1', trialEndsAt: daysFromNow(1) },
      { id: 'org2', createdBy: 'uid2', trialEndsAt: daysFromNow(2) },
    ])
    mockGetFirestore.mockReturnValue(db)
    mockSend.mockRejectedValueOnce(new Error('Resend down')).mockResolvedValueOnce(undefined)

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.errors).toBe(1)
    expect(result.endingSoonSent).toBe(1)
    expect(mockSend).toHaveBeenCalledTimes(2)
  })
})

describe('Early Access Mode and the trial emails', () => {
  it('never says "free access ended" to an organization that early access still covers', async () => {
    const { db, docRefs } = makeMockDb([
      { id: 'old', createdBy: 'uid1', trialEndsAt: daysFromNow(-40) },
    ])
    mockGetFirestore.mockReturnValue(db)
    mockGetEarlyAccess.mockResolvedValue({ active: true, scope: 'platform', endsAt: null })

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.endedSent).toBe(0)
    expect(mockSend).not.toHaveBeenCalled()
    // Not marked as notified, so the email can still go out once early access ends.
    expect(docRefs.get('old')!.set).not.toHaveBeenCalled()
  })

  it('skips the "ending soon" trial email when early access outlasts the trial', async () => {
    const { db } = makeMockDb([{ id: 'org1', createdBy: 'uid1', trialEndsAt: daysFromNow(3) }])
    mockGetFirestore.mockReturnValue(db)
    mockGetEarlyAccess.mockResolvedValue({ active: true, scope: 'org', endsAt: daysFromNow(60) })

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.endingSoonSent).toBe(0)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('still sends the "ending soon" email when early access ends before the trial does', async () => {
    const { db } = makeMockDb([{ id: 'org1', createdBy: 'uid1', trialEndsAt: daysFromNow(6) }])
    mockGetFirestore.mockReturnValue(db)
    mockGetEarlyAccess.mockResolvedValue({ active: true, scope: 'org', endsAt: daysFromNow(2) })

    const result = await runTrialNotificationScan(nullLogger)

    expect(result.endingSoonSent).toBe(1)
  })
})

describe('runEarlyAccessReminderScan', () => {
  function makeEarlyDb(
    orgs: Array<{ id: string; createdBy?: string; earlyAccess?: Record<string, unknown> }>
  ) {
    const sets = new Map<string, ReturnType<typeof vi.fn>>()
    const docs = orgs.map((org) => {
      const set = vi.fn().mockResolvedValue(undefined)
      sets.set(org.id, set)
      return {
        id: org.id,
        ref: { set },
        data: () => ({ name: org.id, createdBy: org.createdBy, earlyAccess: org.earlyAccess }),
      }
    })
    const get = vi.fn().mockResolvedValue({ size: docs.length, docs })
    const where = vi.fn().mockReturnValue({ get })
    const collection = vi.fn().mockReturnValue({ where, get })
    const doc = vi.fn().mockReturnValue({ get: vi.fn().mockResolvedValue({ exists: false }) })
    return { db: { collection, doc }, sets, where, collection }
  }

  it('reminds an organization whose free access ends within 7 days, once', async () => {
    const endsAt = daysFromNow(3)
    const { db, sets } = makeEarlyDb([{ id: 'pilot', createdBy: 'uid1' }])
    mockGetFirestore.mockReturnValue(db)
    mockGetEarlyAccess.mockResolvedValue({ active: true, scope: 'org', endsAt })

    const result = await runEarlyAccessReminderScan(nullLogger)

    expect(result.earlyAccessReminders).toBe(1)
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'admin@example.com', subject: 'ending-3' })
    )
    expect(sets.get('pilot')).toHaveBeenCalledWith(
      { earlyAccess: { reminderSentFor: endsAt.toISOString() } },
      { merge: true }
    )
  })

  it('does not remind again for the same end date', async () => {
    const endsAt = daysFromNow(3)
    const { db } = makeEarlyDb([
      { id: 'pilot', createdBy: 'uid1', earlyAccess: { reminderSentFor: endsAt.toISOString() } },
    ])
    mockGetFirestore.mockReturnValue(db)
    mockGetEarlyAccess.mockResolvedValue({ active: true, scope: 'org', endsAt })

    const result = await runEarlyAccessReminderScan(nullLogger)

    expect(result.earlyAccessReminders).toBe(0)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('sends a new reminder when the end date was moved', async () => {
    const { db } = makeEarlyDb([
      {
        id: 'pilot',
        createdBy: 'uid1',
        earlyAccess: { reminderSentFor: daysFromNow(2).toISOString() },
      },
    ])
    mockGetFirestore.mockReturnValue(db)
    mockGetEarlyAccess.mockResolvedValue({ active: true, scope: 'org', endsAt: daysFromNow(5) })

    const result = await runEarlyAccessReminderScan(nullLogger)

    expect(result.earlyAccessReminders).toBe(1)
  })

  it('stays quiet when there is no end date or it is far away', async () => {
    const { db } = makeEarlyDb([
      { id: 'a', createdBy: 'uid1' },
      { id: 'b', createdBy: 'uid2' },
    ])
    mockGetFirestore.mockReturnValue(db)
    mockGetEarlyAccess
      .mockResolvedValueOnce({ active: true, scope: 'org', endsAt: null })
      .mockResolvedValueOnce({ active: true, scope: 'org', endsAt: daysFromNow(40) })

    const result = await runEarlyAccessReminderScan(nullLogger)

    expect(result.earlyAccessReminders).toBe(0)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('looks at every organization only when the platform-wide switch is ending soon', async () => {
    const quiet = makeEarlyDb([])
    mockGetFirestore.mockReturnValue(quiet.db)
    mockGetPlatformEarlyAccess.mockResolvedValue({ active: true, endsAt: daysFromNow(60) })
    await runEarlyAccessReminderScan(nullLogger)
    expect(quiet.where).toHaveBeenCalledWith('earlyAccess.enabled', '==', true)

    const soon = makeEarlyDb([])
    mockGetFirestore.mockReturnValue(soon.db)
    mockGetPlatformEarlyAccess.mockResolvedValue({ active: true, endsAt: daysFromNow(3) })
    await runEarlyAccessReminderScan(nullLogger)
    expect(soon.where).not.toHaveBeenCalled()
  })
})
