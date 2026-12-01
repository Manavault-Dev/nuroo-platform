'use client'

import { Building2 } from 'lucide-react'
import type { BrandCtx } from './useBrandPage'

export function BrandIdentitySection({ ctx }: { ctx: BrandCtx }) {
  const { currentOrg, form, set, t } = ctx

  return (
    <>
      {/* Identity */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <Building2 className="w-4 h-4 text-primary-600" />
          <h3 className="text-base font-semibold text-gray-900">{t('sectionIdentity')}</h3>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">{t('fieldName')}</label>
          <input
            type="text"
            value={form.name ?? ''}
            onChange={set('name')}
            maxLength={120}
            placeholder={currentOrg?.orgName}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('fieldDescription')}
          </label>
          <textarea
            value={form.description ?? ''}
            onChange={set('description')}
            rows={2}
            maxLength={300}
            placeholder={t('descriptionPlaceholder')}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 resize-none"
          />
        </div>
      </div>
    </>
  )
}
