'use client'

import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { OrgPageTabs } from '@/components/b2b/OrgPageTabs'
import { Save, Loader2 } from 'lucide-react'
import { OrgHeaderCard } from './OrgHeaderCard'
import { MarketplaceChecklistCard } from './MarketplaceChecklistCard'
import { BasicInfoSection } from './BasicInfoSection'
import { MarketplaceProfileSection } from './MarketplaceProfileSection'
import { GallerySection } from './GallerySection'
import { ReviewsSection } from './ReviewsSection'
import { DangerZoneSection } from './DangerZoneSection'
import { useOrganizationPage } from './useOrganizationPage'

export default function OrganizationPage() {
  const ctx = useOrganizationPage()
  const {
    isLoading,
    t,
    saving,
    uploadingImage,
    success,
    error,
    showDeleteConfirm,
    setShowDeleteConfirm,
    deleting,
    currentOrg,
    currentOrgId,
    isAdmin,
    handleSubmit,
    handleDeleteOrg,
  } = ctx

  if (isLoading) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4" />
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

      <div className="max-w-4xl space-y-6">
        <MarketplaceChecklistCard ctx={ctx} />

        <OrgHeaderCard ctx={ctx} />

        <form id="org-form" onSubmit={handleSubmit} className="space-y-6">
          {success && (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm">
              {t('changesSaved')}
            </div>
          )}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
              {error}
            </div>
          )}

          <BasicInfoSection ctx={ctx} />

          <MarketplaceProfileSection ctx={ctx} />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || uploadingImage !== null}
              className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 text-white rounded-2xl min-h-[44px] shadow-md shadow-primary-600/20 text-sm font-medium hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('saving')}</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{t('saveChanges')}</span>
                </>
              )}
            </button>
          </div>
        </form>

        <GallerySection ctx={ctx} />

        <ReviewsSection ctx={ctx} />

        <DangerZoneSection ctx={ctx} />
      </div>

      {showDeleteConfirm && (
        <ConfirmModal
          title={t('deleteOrgTitle')}
          subtitle={t('deleteOrgSubtitle')}
          description={t('deleteOrgDescription')}
          confirmLabel={t('deleteOrgConfirm')}
          cancelLabel={t('deleteOrgCancel')}
          loading={deleting}
          onConfirm={handleDeleteOrg}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </div>
  )
}
