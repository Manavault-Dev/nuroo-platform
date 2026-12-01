'use client'

import { Plus, Copy, Check, Loader2, ExternalLink, Smartphone } from 'lucide-react'
import { primaryButtonClass } from '@/components/ui/soft'
import type { InvitesCtx } from './useInvitesPage'

export function ParentInviteTab({ ctx }: { ctx: InvitesCtx }) {
  const {
    activeTab,
    brandPrimary,
    branding,
    copiedCode,
    creatingParentInvite,
    currentOrg,
    currentOrgId,
    getParentConnectUrl,
    handleCopy,
    handleCreateParentInvite,
    logoCropStyle,
    parentInvites,
    t,
  } = ctx

  return (
    <>
      {activeTab === 'parent' && (
        <div>
          <button
            onClick={handleCreateParentInvite}
            disabled={creatingParentInvite || !currentOrgId}
            className={`${primaryButtonClass} mb-4 disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {creatingParentInvite ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t('creating')}</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>{t('newParentInvite')}</span>
              </>
            )}
          </button>
          {parentInvites.length === 0 ? (
            <p className="text-sm text-gray-500">{t('noParentCodes')}</p>
          ) : (
            <div className="space-y-4">
              {parentInvites.map((invite) => {
                const connectUrl = getParentConnectUrl(invite.inviteCode)
                return (
                  <div
                    key={invite.inviteCode}
                    className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden"
                  >
                    {/* Branded top bar */}
                    <div className="h-1.5 w-full" style={{ background: brandPrimary }} />

                    <div className="p-5 sm:p-6">
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-4 mb-5">
                        <div className="flex items-center gap-3">
                          {branding?.logo ? (
                            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg">
                              <img
                                src={branding.logo}
                                alt="logo"
                                className="h-full w-full object-cover"
                                style={logoCropStyle}
                                onError={(e) => {
                                  ;(e.currentTarget as HTMLImageElement).style.display = 'none'
                                }}
                              />
                            </div>
                          ) : (
                            <div
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0"
                              style={{ background: brandPrimary }}
                            >
                              {(branding?.name || currentOrg?.orgName || 'N')
                                .charAt(0)
                                .toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="text-sm font-semibold text-gray-900">
                              {branding?.name || currentOrg?.orgName}
                            </p>
                            <p className="text-xs text-gray-400">
                              {t('parent')} · {t('expires')}{' '}
                              {new Date(invite.expiresAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <span
                          className="px-2.5 py-1 text-xs font-semibold rounded-full"
                          style={{ background: `${brandPrimary}18`, color: brandPrimary }}
                        >
                          {t('parent')}
                        </span>
                      </div>

                      {/* Invite code */}
                      <div
                        className="rounded-xl px-4 py-4 mb-5 text-center"
                        style={{
                          background: `${brandPrimary}10`,
                          border: `1px solid ${brandPrimary}25`,
                        }}
                      >
                        <p className="text-xs font-medium text-gray-500 mb-1">
                          {t('inviteCodeForApp')}
                        </p>
                        <p
                          className="text-2xl font-bold tracking-widest font-mono"
                          style={{ color: brandPrimary }}
                        >
                          {invite.inviteCode}
                        </p>
                        <button
                          onClick={() => handleCopy(invite.inviteCode)}
                          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors"
                        >
                          {copiedCode === invite.inviteCode ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-green-500" /> {t('copied')}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> {t('copyCodeBtn')}
                            </>
                          )}
                        </button>
                      </div>

                      {/* Branded connect link */}
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-gray-500 flex items-center gap-1.5">
                          <Smartphone className="w-3.5 h-3.5" />
                          Branded parent link
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={connectUrl}
                            readOnly
                            className="flex-1 min-w-0 px-3 py-2 text-xs border border-gray-200 rounded-lg bg-gray-50 font-mono text-gray-600"
                          />
                          <button
                            onClick={() => handleCopy(connectUrl)}
                            className="px-3 py-2 text-xs font-medium bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 transition-colors whitespace-nowrap"
                          >
                            {copiedCode === connectUrl ? t('copied') : t('copyUrl')}
                          </button>
                          <a
                            href={connectUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-center w-9 h-9 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-gray-500" />
                          </a>
                        </div>
                        <p className="text-xs text-gray-400">{t('shareWithParents')}</p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </>
  )
}
