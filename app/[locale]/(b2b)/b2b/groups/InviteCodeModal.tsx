'use client'

import { Modal, ModalBody } from '@/components/ui/Modal'
import { X, Copy, Check } from 'lucide-react'
import type { GroupsCtx } from './useGroupsPage'

export function InviteCodeModal({ ctx }: { ctx: GroupsCtx }) {
  const {
    copiedInvite,
    inviteCode,
    setCopiedInvite,
    setInviteCode,
    setShowInviteModal,
    showInviteModal,
    t,
  } = ctx

  return (
    <>
      {/* ── Invite Modal ─────────────────────────────────────────────────── */}
      {showInviteModal && inviteCode && (
        <Modal
          onClose={() => {
            setShowInviteModal(false)
            setInviteCode(null)
            setCopiedInvite(false)
          }}
          size="sm"
          layer="z-[70]"
        >
          <ModalBody pad="full">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">{t('inviteCodeTitle')}</h2>
              <button
                onClick={() => {
                  setShowInviteModal(false)
                  setInviteCode(null)
                }}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-5">{t('inviteCodeHint')}</p>
            <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 mb-4 text-center">
              <p className="text-3xl font-mono font-bold tracking-[0.25em] text-gray-900 mb-3">
                {inviteCode}
              </p>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(inviteCode)
                  setCopiedInvite(true)
                  setTimeout(() => setCopiedInvite(false), 2000)
                }}
                className={`flex items-center gap-2 mx-auto px-4 py-2 text-sm font-medium rounded-xl transition-all ${copiedInvite ? 'bg-green-100 text-green-700' : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'}`}
              >
                {copiedInvite ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedInvite ? t('copied') : t('copy')}
              </button>
            </div>
            <p className="text-xs text-gray-400 text-center">{t('inviteCodeExpiry')}</p>
          </ModalBody>
        </Modal>
      )}
    </>
  )
}
