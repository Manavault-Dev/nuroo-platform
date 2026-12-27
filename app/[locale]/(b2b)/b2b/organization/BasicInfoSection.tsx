'use client'

import { Select } from '@/components/ui/Select'
import { ORG_CATEGORIES } from '@/lib/b2b/countries'
import type { OrganizationCtx } from './useOrganizationPage'

export function BasicInfoSection({ ctx }: { ctx: OrganizationCtx }) {
  const {
    categories,
    city,
    country,
    countryOptions,
    inputCls,
    locale,
    orgName,
    saving,
    setCity,
    setCountry,
    setOrgName,
    t,
    toggleCategory,
  } = ctx

  return (
    <>
      {/* ── Basic Info ── */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
        <h3 className="text-base font-semibold text-gray-900 mb-5">{t('orgInfo')}</h3>
        <div className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">{t('orgName')}</label>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              required
              minLength={1}
              maxLength={200}
              disabled={saving}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                {t('country')}
              </label>
              <Select
                value={country}
                onChange={setCountry}
                disabled={saving}
                placeholder={t('countryPlaceholder')}
                options={[{ value: '', label: t('countryPlaceholder') }, ...countryOptions]}
                buttonClassName="px-4 py-2.5"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">{t('city')}</label>
              <input
                type="text"
                id="org-field-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={80}
                disabled={saving}
                placeholder={t('cityPlaceholder')}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('categories')}
            </label>
            <p className="text-xs text-gray-500 mb-3">{t('categoriesHint')}</p>
            <div
              id="org-field-categories"
              tabIndex={-1}
              className="flex flex-wrap gap-2 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              {ORG_CATEGORIES.map((cat) => {
                const active = categories.includes(cat.key)
                const label = locale === 'ru' ? cat.ru : locale === 'ky' ? cat.ky : cat.en
                return (
                  <button
                    key={cat.key}
                    type="button"
                    disabled={saving}
                    onClick={() => toggleCategory(cat.key)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-primary-600 text-white border-primary-600'
                        : 'bg-white text-gray-600 border-gray-300 hover:border-primary-400 hover:text-primary-600'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
