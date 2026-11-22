/**
 * The claim notifications are best-effort side effects: the team gets an
 * email about a new claim, the claimant gets told the outcome. They must
 * carry the right content AND never throw (a mail outage must not fail the
 * claim request).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const mockSend = vi.fn()
vi.mock('../../../modules/email/resend.provider.js', () => ({
  getEmailProvider: () => ({ send: (...args: unknown[]) => mockSend(...args) }),
}))

const mockDispatch = vi.fn()
vi.mock('../../../modules/notifications/index.js', () => ({
  dispatch: (...args: unknown[]) => mockDispatch(...args),
}))

const mockGetUser = vi.fn()
vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getAuth: () => ({ getUser: (...args: unknown[]) => mockGetUser(...args) }),
}))

vi.mock('../../../config/index.js', () => ({
  config: { NEXT_PUBLIC_B2B_URL: 'https://usenuroo.com' },
}))

import {
  notifyAdminsClaimSubmitted,
  notifyClaimantDecision,
} from '../orgClaimNotifications.service.js'

const claim = {
  orgId: 'org1',
  orgName: 'Центр Умка',
  claimId: 'claim1',
  uid: 'parent_1',
  contactName: 'Айгуль',
  contactPhone: '+996555000000',
  note: 'Я директор',
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSend.mockResolvedValue(undefined)
  mockDispatch.mockResolvedValue(undefined)
  mockGetUser.mockResolvedValue({
    email: 'owner@example.com',
    displayName: 'Owner',
    phoneNumber: null,
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  delete process.env.CLAIMS_NOTIFY_EMAIL
  vi.restoreAllMocks()
})

describe('notifyAdminsClaimSubmitted', () => {
  it('emails the team with the organization, contacts and a link to the review page', async () => {
    await notifyAdminsClaimSubmitted(claim)

    expect(mockSend).toHaveBeenCalledTimes(1)
    const mail = mockSend.mock.calls[0][0]
    expect(mail.to).toBe('support@usenuroo.com')
    expect(mail.subject).toBe('Заявка на подключение: Центр Умка')
    expect(mail.replyTo).toBe('owner@example.com')
    for (const part of [
      'Центр Умка',
      'Айгуль',
      '+996555000000',
      'Я директор',
      'owner@example.com',
    ]) {
      expect(mail.html).toContain(part)
      expect(mail.text).toContain(part)
    }
    expect(mail.html).toContain('https://usenuroo.com/b2b/admin/org-claims')
  })

  it('can be redirected with CLAIMS_NOTIFY_EMAIL', async () => {
    process.env.CLAIMS_NOTIFY_EMAIL = 'sales@usenuroo.com'

    await notifyAdminsClaimSubmitted(claim)

    expect(mockSend.mock.calls[0][0].to).toBe('sales@usenuroo.com')
  })

  it('still sends when the claim has no contact details (older apps)', async () => {
    await notifyAdminsClaimSubmitted({
      orgId: 'org1',
      orgName: 'Org',
      claimId: 'claim1',
      uid: 'parent_1',
    })

    expect(mockSend).toHaveBeenCalledTimes(1)
    // The account email is what lets the team reach the claimant.
    expect(mockSend.mock.calls[0][0].html).toContain('owner@example.com')
  })

  it('escapes user-provided text so it cannot inject HTML into the email', async () => {
    await notifyAdminsClaimSubmitted({
      ...claim,
      contactName: '<script>alert(1)</script>',
      note: '"><img src=x onerror=alert(1)>',
    })

    const html = mockSend.mock.calls[0][0].html as string
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;script&gt;')
  })

  it('keeps the subject on one line even if the name contains newlines', async () => {
    await notifyAdminsClaimSubmitted({ ...claim, orgName: 'Evil\r\nBcc: x@y.z' })

    expect(mockSend.mock.calls[0][0].subject).not.toMatch(/[\r\n]/)
  })

  it('never throws when the email provider fails', async () => {
    mockSend.mockRejectedValue(new Error('resend down'))

    await expect(notifyAdminsClaimSubmitted(claim)).resolves.toBeUndefined()
  })

  it('never throws when the account lookup fails, and still sends', async () => {
    mockGetUser.mockRejectedValue(new Error('no such user'))

    await expect(notifyAdminsClaimSubmitted(claim)).resolves.toBeUndefined()
    expect(mockSend).toHaveBeenCalledTimes(1)
  })
})

describe('notifyClaimantDecision', () => {
  it('on approval: in-app/push says to sign in, and the email lists the steps', async () => {
    await notifyClaimantDecision({
      approved: true,
      orgId: 'org1',
      orgName: 'Центр Умка',
      claimId: 'claim1',
      uid: 'parent_1',
    })

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'parent_1',
        type: 'org_claim_approved',
        category: 'organizationUpdates',
        title: 'Организацию подключили',
        dedupKey: 'org_claim:claim1:approved',
      })
    )
    expect(mockDispatch.mock.calls[0][0].body).toContain('usenuroo.com/b2b')

    expect(mockSend).toHaveBeenCalledTimes(1)
    const mail = mockSend.mock.calls[0][0]
    expect(mail.to).toBe('owner@example.com')
    expect(mail.html).toContain('https://usenuroo.com/b2b')
    expect(mail.html).toContain('owner@example.com')
    expect(mail.html).toContain('пробный период')
  })

  it('on rejection: says why and how to reach us', async () => {
    await notifyClaimantDecision({
      approved: false,
      orgId: 'org1',
      orgName: 'Центр Умка',
      claimId: 'claim1',
      uid: 'parent_1',
      reason: 'Не смогли подтвердить владение',
    })

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'org_claim_rejected', dedupKey: 'org_claim:claim1:rejected' })
    )
    const body = mockDispatch.mock.calls[0][0].body as string
    expect(body).toContain('Не смогли подтвердить владение')
    expect(body).toContain('support@usenuroo.com')
    expect(mockSend.mock.calls[0][0].html).toContain('Не смогли подтвердить владение')
  })

  it('rejection without a reason still explains itself', async () => {
    await notifyClaimantDecision({
      approved: false,
      orgId: 'org1',
      orgName: 'Org',
      claimId: 'claim1',
      uid: 'parent_1',
    })

    expect(mockDispatch.mock.calls[0][0].body).toContain('не смогли подтвердить')
  })

  it('sends only the in-app notification when the account has no email', async () => {
    mockGetUser.mockResolvedValue({ email: null, displayName: null, phoneNumber: '+996555' })

    await notifyClaimantDecision({
      approved: true,
      orgId: 'org1',
      orgName: 'Org',
      claimId: 'claim1',
      uid: 'parent_1',
    })

    expect(mockDispatch).toHaveBeenCalledTimes(1)
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('still emails when the in-app notification fails, and never throws', async () => {
    mockDispatch.mockRejectedValue(new Error('push down'))

    await expect(
      notifyClaimantDecision({
        approved: true,
        orgId: 'org1',
        orgName: 'Org',
        claimId: 'claim1',
        uid: 'parent_1',
      })
    ).resolves.toBeUndefined()
    expect(mockSend).toHaveBeenCalledTimes(1)
  })

  it('never throws when the email fails', async () => {
    mockSend.mockRejectedValue(new Error('resend down'))

    await expect(
      notifyClaimantDecision({
        approved: false,
        orgId: 'org1',
        orgName: 'Org',
        claimId: 'claim1',
        uid: 'parent_1',
      })
    ).resolves.toBeUndefined()
  })

  it('escapes the organization name and reason in the email', async () => {
    await notifyClaimantDecision({
      approved: false,
      orgId: 'org1',
      orgName: '<b>Org</b>',
      claimId: 'claim1',
      uid: 'parent_1',
      reason: '<script>x</script>',
    })

    const html = mockSend.mock.calls[0][0].html as string
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<b>Org</b>')
  })
})
