'use client'

import { CheckCircle2, Building2 } from 'lucide-react'
import Link from 'next/link'
import type { OrgCtx } from './useOrgPage'

export function ClaimBanner({ ctx }: { ctx: OrgCtx }) {
  const { claimState, claimSubmitting, handleClaimOrg, locale, t } = ctx

  return (
    <>
      {/* Claim this organization */}
      {claimState?.myClaim?.status === 'pending' ? (
        <div className="mb-6 rounded-3xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-5 flex items-start gap-3">
          <Building2 className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
              {t('claimPendingTitle')}
            </p>
            <p className="text-sm text-amber-700 dark:text-amber-400 mt-1">
              {t('claimPendingSub')}
            </p>
          </div>
        </div>
      ) : claimState?.myClaim?.status === 'approved' ? (
        <div className="mb-6 rounded-3xl border border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-950/30 p-5 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-green-800 dark:text-green-300">
              {t('claimApprovedTitle')}
            </p>
            <p className="text-sm text-green-700 dark:text-green-400 mt-1">
              {t('claimApprovedSub')}
            </p>
          </div>
          <Link
            href={`/${locale}/b2b`}
            className="shrink-0 px-4 py-2.5 rounded-2xl bg-green-600 shadow-md shadow-green-600/20 hover:bg-green-700 text-white text-sm font-semibold transition-colors"
          >
            {t('claimApprovedCta')}
          </Link>
        </div>
      ) : claimState?.claimable ? (
        <div className="mb-6 rounded-3xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 flex items-start gap-3">
          <Building2 className="w-5 h-5 text-gray-500 dark:text-gray-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{t('claimTitle')}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{t('claimSub')}</p>
            {claimState.myClaim?.status === 'rejected' && (
              <p className="text-sm text-amber-700 dark:text-amber-400 mt-2">
                {t('claimRejectedNote')}
              </p>
            )}
          </div>
          <button
            onClick={handleClaimOrg}
            disabled={claimSubmitting}
            className="shrink-0 px-4 py-2.5 rounded-2xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 text-sm font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors disabled:opacity-60"
          >
            {claimSubmitting ? t('claimSubmitting') : t('claimBtn')}
          </button>
        </div>
      ) : null}
    </>
  )
}
