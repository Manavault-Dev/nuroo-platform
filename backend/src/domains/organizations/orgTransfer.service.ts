import admin from 'firebase-admin'
import type { Firestore } from 'firebase-admin/firestore'

import { FREE_TRIAL_DAYS, FREE_TRIAL_PLAN_ID } from '../payments/planLimits.js'

/**
 * Ownership transfer. The current owner generates a one-time code (an
 * `invites/{code}` doc with type 'ownership_transfer'); whoever redeems it
 * becomes org_admin and the previous owner is removed in the same step, so an
 * organization is never left with two parties believing they own it, and the
 * previous owner cannot keep editing it afterwards.
 */

export const OWNERSHIP_TRANSFER_TYPE = 'ownership_transfer'
export const TRANSFER_CODE_TTL_DAYS = 7

type OrgData = Record<string, unknown>

/** Who may hand an organization over: an active org_admin, or the creator of a self-serve basic org. */
export async function canTransferOrg(
  db: Firestore,
  orgId: string,
  uid: string,
  orgData: OrgData
): Promise<boolean> {
  const member = await db.doc(`organizations/${orgId}/members/${uid}`).get()
  if (member.exists) {
    const data = member.data()!
    return data.role === 'org_admin' && data.status !== 'inactive'
  }
  return orgData.tier === 'basic' && orgData.createdBy === uid
}

export type TransferResult = { ok: true } | { ok: false; code: 400 | 403; error: string }

/**
 * Completes a transfer for a validated, active transfer code. Re-checks that
 * the sender is still allowed to hand the organization over, and consumes the
 * code atomically so a double-submit cannot apply it twice.
 */
export async function completeOwnershipTransfer(
  db: Firestore,
  params: { code: string; orgId: string; toUid: string; toEmail?: string }
): Promise<TransferResult> {
  const { code, orgId, toUid, toEmail } = params
  const inviteRef = db.doc(`invites/${code}`)
  const orgRef = db.doc(`organizations/${orgId}`)
  const now = new Date()
  const nowTs = admin.firestore.Timestamp.fromDate(now)

  const outcome = await db.runTransaction(async (tx) => {
    const [inviteSnap, orgSnap] = await Promise.all([tx.get(inviteRef), tx.get(orgRef)])
    const invite = inviteSnap.data()
    const org = orgSnap.data()
    if (!invite || !org || invite.isActive === false || (invite.usedCount ?? 0) >= 1) {
      return { ok: false, code: 400, error: 'Transfer code is no longer valid' } as const
    }

    const fromUid = invite.transferFrom as string
    if (fromUid === toUid) {
      return { ok: false, code: 400, error: 'You cannot accept your own transfer code' } as const
    }

    // A code issued by a platform admin hands over a listing that has no owner:
    // there is no sender membership to check or remove, only that the listing
    // is still unowned when the code is redeemed.
    const platformIssued = invite.byPlatformAdmin === true
    if (platformIssued && org.status !== 'unclaimed') {
      return {
        ok: false,
        code: 403,
        error: 'This organization already has an owner',
      } as const
    }

    const fromMemberRef = orgRef.collection('members').doc(fromUid)
    const toMemberRef = orgRef.collection('members').doc(toUid)
    const [fromMemberSnap] = await Promise.all([tx.get(fromMemberRef), tx.get(toMemberRef)])

    const senderIsAdmin =
      fromMemberSnap.exists &&
      fromMemberSnap.data()!.role === 'org_admin' &&
      fromMemberSnap.data()!.status !== 'inactive'
    const senderIsBasicCreator =
      !fromMemberSnap.exists && org.tier === 'basic' && org.createdBy === fromUid
    if (!platformIssued && !senderIsAdmin && !senderIsBasicCreator) {
      return {
        ok: false,
        code: 403,
        error: 'The sender no longer has the right to transfer this organization',
      } as const
    }

    const orgUpdate: Record<string, unknown> = {
      status: 'active',
      claimedBy: toUid,
      claimedAt: nowTs,
      crmEnabled: true,
      transferredFrom: fromUid,
      transferredAt: nowTs,
      // `createdBy` doubles as "the owner": requireOrgMember re-activates an
      // inactive member who is the org's creator, so leaving the previous
      // owner here would let them walk straight back in. Keep the history.
      createdBy: toUid,
      originalCreatedBy:
        (org.originalCreatedBy as string | undefined) ??
        (platformIssued ? ((org.createdBy as string | null) ?? null) : fromUid),
      // The self-serve basic tier is what lets the original creator edit or
      // delete the listing from the mobile app; after a hand-over only the new
      // owner may do that.
      tier: admin.firestore.FieldValue.delete(),
      updatedAt: nowTs,
    }
    // A self-serve listing has no billing yet — the new owner starts the same
    // free trial as any claimed organization. Existing billing is kept as is.
    if (!org.billing) {
      const trialEnds = new Date(now)
      trialEnds.setDate(trialEnds.getDate() + FREE_TRIAL_DAYS)
      orgUpdate.nurooPlan = org.nurooPlan ?? 'nuroo_business'
      orgUpdate.billing = {
        provider: 'manual',
        status: 'trialing',
        plan: FREE_TRIAL_PLAN_ID,
        trialEndsAt: admin.firestore.Timestamp.fromDate(trialEnds),
        currentPeriodEnd: null,
        updatedAt: nowTs,
      }
      orgUpdate.freeTrial = {
        planId: FREE_TRIAL_PLAN_ID,
        startedAt: nowTs,
        expiresAt: admin.firestore.Timestamp.fromDate(trialEnds),
      }
    }
    tx.update(orgRef, orgUpdate)

    tx.set(toMemberRef, { uid: toUid, role: 'org_admin', status: 'active', joinedAt: nowTs })
    if (fromMemberSnap.exists) {
      tx.update(fromMemberRef, { status: 'inactive', removedAt: nowTs, removedBy: toUid })
    }

    tx.update(inviteRef, {
      isActive: false,
      usedCount: 1,
      acceptedBy: toUid,
      acceptedAt: nowTs,
    })

    return {
      ok: true,
      fromUid,
      platformIssued,
      orgName: (org.name as string) ?? orgId,
      country: org.country,
    } as const
  })

  if (!outcome.ok) return outcome

  // Secondary indexes. The transfer itself is already committed, so these are
  // best-effort repairs rather than reasons to fail the request.
  const { fromUid, platformIssued, orgName, country } = outcome
  await db
    .doc(`specialists/${toUid}/organizations/${orgId}`)
    .set({
      orgId,
      orgName,
      country: country ?? null,
      role: 'org_admin',
      status: 'active',
      updatedAt: nowTs,
    })
    .catch(() => undefined)

  const toSpecialistRef = db.doc(`specialists/${toUid}`)
  await toSpecialistRef
    .get()
    .then((snap) =>
      snap.exists
        ? toSpecialistRef.update({ orgId, role: 'org_admin', updatedAt: nowTs })
        : toSpecialistRef.set({
            uid: toUid,
            email: toEmail || '',
            fullName: '',
            orgId,
            role: 'org_admin',
            createdAt: nowTs,
            updatedAt: nowTs,
          })
    )
    .catch(() => undefined)

  if (!platformIssued) {
    await removeFromSpecialistIndex(db, fromUid, orgId, nowTs).catch(() => undefined)
  }

  return { ok: true }
}

/**
 * Drops the previous owner's index entry for this org. The user-level
 * `specialists/{uid}.orgId` is a single "current org" pointer, so it is only
 * touched when it points at the transferred org, and is moved to another
 * active org of theirs when they have one.
 */
async function removeFromSpecialistIndex(
  db: Firestore,
  uid: string,
  orgId: string,
  nowTs: admin.firestore.Timestamp
): Promise<void> {
  await db
    .doc(`specialists/${uid}/organizations/${orgId}`)
    .set({ status: 'inactive', removedAt: nowTs }, { merge: true })

  const specialistRef = db.doc(`specialists/${uid}`)
  const specialistSnap = await specialistRef.get()
  if (!specialistSnap.exists || specialistSnap.data()!.orgId !== orgId) return

  const others = await db.collection(`specialists/${uid}/organizations`).get()
  const next = others.docs.find((d) => d.id !== orgId && d.data().status === 'active')
  if (next) {
    await specialistRef.update({
      orgId: next.id,
      role: next.data().role ?? 'org_admin',
      updatedAt: nowTs,
    })
  } else {
    await specialistRef.update({
      orgId: admin.firestore.FieldValue.delete(),
      role: admin.firestore.FieldValue.delete(),
      updatedAt: nowTs,
    })
  }
}
