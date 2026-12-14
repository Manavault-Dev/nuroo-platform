'use client'

import { Plus, Copy, Check, Loader2, RefreshCw, FileSpreadsheet } from 'lucide-react'
import type { InvitesCtx } from './useInvitesPage'
import { ChildInviteQr } from '@/components/b2b/ChildInviteQr'

export function ChildInviteTab({ ctx }: { ctx: InvitesCtx }) {
  const {
    activeTab,
    childGroupLabel,
    childInvites,
    childName,
    copiedCode,
    creatingChildInvite,
    currentOrgId,
    handleCopy,
    handleCreateChildInvite,
    handleRegenerateChildInvite,
    handleReviewClaim,
    regeneratingChildId,
    reviewingChildId,
    setChildGroupLabel,
    setChildName,
    setShowImportModal,
    t,
    tChild,
    tChildImport,
  } = ctx

  return (
    <>
      {activeTab === 'child' && (
        <div>
          <div className="flex items-start justify-between gap-4 mb-4">
            <p className="text-sm text-gray-500">{tChild('subtitle')}</p>
            <button
              onClick={() => setShowImportModal(true)}
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-primary-700 bg-primary-50 rounded-lg hover:bg-primary-100 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {tChildImport('importFromExcel')}
            </button>
          </div>

          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-6 mb-6">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder={tChild('childNamePlaceholder')}
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl"
              />
              <input
                type="text"
                value={childGroupLabel}
                onChange={(e) => setChildGroupLabel(e.target.value)}
                placeholder={tChild('groupPlaceholder')}
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl"
              />
              <button
                onClick={handleCreateChildInvite}
                disabled={creatingChildInvite || !childName.trim() || !currentOrgId}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                {creatingChildInvite ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>{tChild('create')}</span>
              </button>
            </div>
          </div>

          {childInvites.length === 0 ? (
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8 text-center text-gray-500">
              {tChild('noInvites')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {childInvites.map((invite) => (
                <div
                  key={invite.childId}
                  className="bg-white rounded-3xl shadow-sm border border-gray-100 p-5 flex flex-col items-center text-center"
                >
                  <p className="font-semibold text-gray-900">{invite.childName}</p>
                  {invite.groupLabel && (
                    <p className="text-xs text-gray-500 mb-3">{invite.groupLabel}</p>
                  )}
                  <ChildInviteQr link={invite.link} />
                  <p className="text-xs text-gray-400 mt-3 mb-3">
                    {tChild('scanToConnect', { name: invite.childName })}
                  </p>
                  <span
                    className={`px-2.5 py-1 text-xs font-semibold rounded-full mb-3 ${
                      invite.status === 'claimed'
                        ? 'bg-green-100 text-green-700'
                        : invite.status === 'pending_review'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {invite.status === 'claimed'
                      ? tChild('statusClaimed')
                      : invite.status === 'pending_review'
                        ? tChild('statusPendingReview')
                        : tChild('statusPending')}
                  </span>
                  {invite.status === 'pending_review' && (
                    <div className="w-full mb-2">
                      <p className="text-xs text-amber-600 mb-2">{tChild('pendingReviewHint')}</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleReviewClaim(invite.childId, true)}
                          disabled={reviewingChildId === invite.childId}
                          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                        >
                          {reviewingChildId === invite.childId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            tChild('approveBtn')
                          )}
                        </button>
                        <button
                          onClick={() => handleReviewClaim(invite.childId, false)}
                          disabled={reviewingChildId === invite.childId}
                          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-red-50 text-red-600 rounded-lg hover:bg-red-100 disabled:opacity-50 transition-colors"
                        >
                          {tChild('rejectBtn')}
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="flex gap-2 w-full">
                    <button
                      onClick={() => handleCopy(invite.link)}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                    >
                      {copiedCode === invite.link ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-green-600" /> {t('copied')}
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> {tChild('copyLink')}
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => handleRegenerateChildInvite(invite)}
                      disabled={
                        regeneratingChildId === invite.childId ||
                        invite.status === 'claimed' ||
                        invite.status === 'pending_review'
                      }
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {regeneratingChildId === invite.childId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      {tChild('regenerate')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  )
}
