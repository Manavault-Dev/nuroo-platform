'use client'

import { Trash2 } from 'lucide-react'
import type { OrganizationCtx } from './useOrganizationPage'

export function DangerZoneSection({ ctx }: { ctx: OrganizationCtx }) {
  const { deleteError, setShowDeleteConfirm, t } = ctx

  return (
    <>
      {/* ── Danger zone ── */}
      <div className="bg-white rounded-xl shadow-sm border border-red-100 p-6">
        <h3 className="text-base font-semibold text-gray-900 mb-1">{t('dangerZoneTitle')}</h3>
        <p className="text-sm text-gray-500 mb-4">{t('dangerZoneSubtitle')}</p>
        {deleteError && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm mb-4">
            {deleteError}
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowDeleteConfirm(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-red-600 border border-red-200 hover:bg-red-50 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          {t('deleteOrgButton')}
        </button>
      </div>
    </>
  )
}
