'use client'

import { ChildrenImportModal } from '@/components/b2b/ChildrenImportModal'
import { Analytics } from '@/lib/analytics'
import { GroupInviteTab } from './GroupInviteTab'
import { SpecialistInviteTab } from './SpecialistInviteTab'
import { ParentInviteTab } from './ParentInviteTab'
import { ChildInviteTab } from './ChildInviteTab'
import { useInvitesPage } from './useInvitesPage'

export default function InvitesPage() {
  const ctx = useInvitesPage()
  const {
    t,
    currentOrgId,
    isAdmin,
    isLoading,
    activeTab,
    setActiveTab,
    childInvites,
    setChildInvites,
    showImportModal,
    setShowImportModal,
    isSpecialist,
    tabs,
  } = ctx

  if (isLoading) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    )
  }

  if (!isSpecialist) {
    return null
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">{t('title')}</h2>
        <p className="text-gray-600 mt-2">{isAdmin ? t('introAdmin') : t('introSpecialist')}</p>
      </div>

      <div className="mb-6 flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl bg-gray-100 p-1.5">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`min-h-[40px] whitespace-nowrap rounded-xl px-5 py-2 text-sm font-semibold transition-all ${
              activeTab === tab.key
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
            {!!tab.badge && (
              <span className="ml-2 inline-flex min-w-5 justify-center rounded-full bg-primary-600 px-1.5 text-xs font-semibold text-white">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="w-full max-w-4xl space-y-6">
        <GroupInviteTab ctx={ctx} />

        <SpecialistInviteTab ctx={ctx} />

        <ParentInviteTab ctx={ctx} />

        <ChildInviteTab ctx={ctx} />
      </div>

      {currentOrgId && (
        <ChildrenImportModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          orgId={currentOrgId}
          onImported={(createdRows) => {
            Analytics.organizationChildAdded({ source: 'file_import', count: createdRows.length })
            Analytics.organizationParentInviteCreated({
              source: 'file_import',
              count: createdRows.length,
            })
            setChildInvites([
              ...createdRows.map((c) => ({
                childId: c.childId,
                childName: c.childName,
                groupLabel: null,
                token: c.token,
                link: c.link,
                status: 'pending' as const,
              })),
              ...childInvites,
            ])
          }}
        />
      )}
    </div>
  )
}
