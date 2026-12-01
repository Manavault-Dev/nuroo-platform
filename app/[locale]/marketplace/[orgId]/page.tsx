'use client'

import { Calendar } from 'lucide-react'
import Link from 'next/link'
import { ClaimOrgModal } from './ClaimOrgModal'
import { AdmissionRequestModal } from '@/components/marketplace/org/AdmissionRequestModal'
import { OrgCover } from './OrgCover'
import { OrgHeader } from './OrgHeader'
import { ClaimBanner } from './ClaimBanner'
import { BranchesSection } from './BranchesSection'
import { SpecialistsList } from './SpecialistsList'
import { BookingSection } from './BookingSection'
import { useOrgPage } from './useOrgPage'

export default function OrgPage() {
  const ctx = useOrgPage()
  const {
    t,
    locale,
    orgId,
    user,
    org,
    branches,
    loadError,
    loading,
    readiness,
    claimSubmitting,
    claimModalOpen,
    setClaimModalOpen,
    claimFormError,
    requestModal,
    setRequestModal,
    handleSubmitClaim,
  } = ctx

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-10 h-10 border-4 border-primary-400 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (loadError || !org) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <p className="text-red-500">{loadError || t('loadError')}</p>
        <Link href={`/${locale}/marketplace`} className="text-primary-600 hover:underline">
          {t('back')}
        </Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 pt-14 md:pt-16">
      <OrgCover ctx={ctx} />

      <div className="max-w-5xl mx-auto px-4">
        <OrgHeader ctx={ctx} />

        <ClaimBanner ctx={ctx} />

        <BranchesSection ctx={ctx} />

        {readiness && !readiness.isBookable && (
          <div className="mb-6 rounded-3xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-5 flex items-start gap-3">
            <Calendar className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                {t('bookingUnavailableTitle')}
              </p>
              <p className="text-sm text-amber-700 dark:text-amber-400 mt-1">
                {!readiness.hasSpecialist
                  ? t('bookingUnavailableNoSpecialist')
                  : !readiness.hasService
                    ? t('bookingUnavailableNoService')
                    : t('bookingUnavailableNoSlot')}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 pb-16">
          <SpecialistsList ctx={ctx} />

          <BookingSection ctx={ctx} />
        </div>
      </div>

      {requestModal && (
        <AdmissionRequestModal
          orgId={orgId}
          branch={requestModal.branch}
          branches={branches}
          onClose={() => setRequestModal(null)}
        />
      )}

      {claimModalOpen && (
        <ClaimOrgModal
          defaultName={user?.displayName ?? ''}
          submitting={claimSubmitting}
          error={claimFormError}
          onSubmit={(contact) => void handleSubmitClaim(contact)}
          onClose={() => setClaimModalOpen(false)}
        />
      )}
    </div>
  )
}
