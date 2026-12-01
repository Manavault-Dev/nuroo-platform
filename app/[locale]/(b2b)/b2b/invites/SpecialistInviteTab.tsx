'use client'

import { Key, Plus, Copy, Check, Loader2 } from 'lucide-react'
import { primaryButtonClass } from '@/components/ui/soft'
import type { InvitesCtx } from './useInvitesPage'

export function SpecialistInviteTab({ ctx }: { ctx: InvitesCtx }) {
  const {
    activeTab,
    copiedCode,
    creating,
    currentOrgId,
    getInviteUrl,
    handleCopy,
    handleCreateInvite,
    invites,
    isAdmin,
    t,
  } = ctx

  return (
    <>
      {isAdmin && activeTab === 'specialist' && (
        <div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap mb-4">
            <button
              onClick={() => handleCreateInvite('specialist')}
              disabled={creating || !currentOrgId}
              className={`${primaryButtonClass} w-full disabled:opacity-50 disabled:cursor-not-allowed sm:w-auto`}
            >
              {creating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('creating')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t('newSpecialistInvite')}</span>
                </>
              )}
            </button>
            <button
              onClick={() => handleCreateInvite('org_admin')}
              disabled={creating || !currentOrgId}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-violet-600/20 transition-all hover:-translate-y-0.5 hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {creating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('creating')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t('newAdminInvite')}</span>
                </>
              )}
            </button>
          </div>
          {invites.length === 0 ? (
            <p className="text-sm text-gray-500">{t('noSpecialistCodes')}</p>
          ) : (
            <div className="space-y-4">
              {invites.map((invite) => (
                <div
                  key={invite.inviteCode}
                  className="bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-6"
                >
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Key className="w-5 h-5 text-primary-600" />
                        <code className="break-all font-mono text-base font-semibold text-gray-900 sm:text-lg">
                          {invite.inviteCode}
                        </code>
                        <span className="px-2.5 py-1 text-xs font-semibold bg-primary-100 text-primary-700 rounded-full">
                          {t('specialist')}
                        </span>
                      </div>
                      <div className="space-y-1 text-sm text-gray-600 sm:ml-8">
                        <p>
                          {t('role')}{' '}
                          <span className="font-medium">
                            {invite.role === 'org_admin' || invite.role === 'admin'
                              ? t('administrator')
                              : t('specialist')}
                          </span>
                        </p>
                        <p>
                          {t('expires')}{' '}
                          <span className="font-medium">
                            {new Date(invite.expiresAt).toLocaleDateString()}
                          </span>
                        </p>
                        {invite.maxUses && (
                          <p>
                            {t('maxUses')} <span className="font-medium">{invite.maxUses}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <button
                        onClick={() => handleCopy(invite.inviteCode)}
                        className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
                        title={t('copyCode')}
                      >
                        {copiedCode === invite.inviteCode ? (
                          <Check className="w-5 h-5 text-green-600" />
                        ) : (
                          <Copy className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="border-t border-gray-200 pt-4 sm:ml-8">
                    <p className="text-xs text-gray-500 mb-2">{t('registrationUrl')}</p>
                    <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={getInviteUrl(invite.inviteCode)}
                        readOnly
                        className="w-full min-w-0 flex-1 px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50 font-mono"
                      />
                      <button
                        onClick={() => handleCopy(getInviteUrl(invite.inviteCode))}
                        className="w-full px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors sm:w-auto"
                      >
                        {copiedCode === getInviteUrl(invite.inviteCode)
                          ? t('copied')
                          : t('copyUrl')}
                      </button>
                    </div>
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
