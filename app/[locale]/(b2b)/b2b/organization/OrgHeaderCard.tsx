'use client'

import { Building2, Users } from 'lucide-react'
import type { OrganizationCtx } from './useOrganizationPage'

export function OrgHeaderCard({ ctx }: { ctx: OrganizationCtx }) {
  const { currentOrg, t } = ctx

  // The page only shows this card once an organization is chosen.
  if (!currentOrg) return null

  return (
    <>
      {/* Org header card */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-start gap-4">
          <div className="bg-primary-100 p-4 rounded-xl shrink-0">
            <Building2 className="w-8 h-8 text-primary-600" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-semibold text-gray-900 mb-1 truncate">
              {currentOrg.orgName}
            </h3>
            <p className="text-sm text-gray-500 mb-3">
              {t('organizationId')} {currentOrg.orgId}
            </p>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Users className="w-4 h-4 shrink-0" />
              <span>
                {t('yourRole')}{' '}
                <span className="font-medium text-gray-900">{t('administrator')}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
