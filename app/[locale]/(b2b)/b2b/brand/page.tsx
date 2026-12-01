'use client'

import { OrgPageTabs } from '@/components/b2b/OrgPageTabs'
import { Save, Loader2, CheckCircle2 } from 'lucide-react'
import { BrandIdentitySection } from './BrandIdentitySection'
import { BrandVisualSection } from './BrandVisualSection'
import { BrandFooterNote } from './BrandFooterNote'
import { BrandPreviewPanel } from './BrandPreviewPanel'
import { useBrandPage } from './useBrandPage'

export default function BrandSettingsPage() {
  const ctx = useBrandPage()
  const {
    isLoading,
    t,
    currentOrgId,
    currentOrg,
    isAdmin,
    saving,
    saved,
    saveError,
    handleSubmit,
    activeTokens,
  } = ctx

  if (isLoading) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/3" />
          <div className="h-64 bg-gray-200 rounded" />
        </div>
      </div>
    )
  }

  if (!isAdmin || !currentOrg) return null

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">{t('title')}</h2>
        <p className="text-gray-600 mt-1 mb-4">{t('subtitle')}</p>
        <OrgPageTabs orgId={currentOrgId} />
      </div>

      <div className="max-w-5xl grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-2 space-y-6">
          <BrandIdentitySection ctx={ctx} />

          <BrandVisualSection ctx={ctx} />

          <BrandFooterNote ctx={ctx} />

          {saved && (
            <div className="flex items-center gap-2 text-green-700 bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm">
              <CheckCircle2 className="w-4 h-4" />
              {t('saved')}
            </div>
          )}

          {saveError && (
            <div className="px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
              {saveError}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-6 py-3 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
              style={{
                backgroundColor: activeTokens.buttonBg,
                color: activeTokens.buttonText,
              }}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? t('saving') : t('save')}
            </button>
          </div>
        </form>

        <BrandPreviewPanel ctx={ctx} />
      </div>
    </div>
  )
}
