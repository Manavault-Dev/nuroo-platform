'use client'

import { Spinner } from '@/components/ui/Spinner'
import { X, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { IconBadge } from '@/components/ui/soft'
import { labelClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { Modal, ModalBody } from '@/components/ui/Modal'
import type { FinanceCtx } from './useFinancePage'

export function FinikConfigModal({ ctx }: { ctx: FinanceCtx }) {
  const {
    finikConfigured,
    finikForm,
    finikInfo,
    handleSaveFinik,
    savingFinik,
    setFinikForm,
    setShowFinikModal,
    setShowMerchantId,
    showFinikModal,
    showMerchantId,
    t,
  } = ctx

  return (
    <>
      {/* ── FINIK CONFIG MODAL ──────────────────────────────────────────── */}
      {showFinikModal && (
        <Modal>
          <ModalBody pad="full">
            {/* Header */}
            <div className="flex items-start justify-between mb-5">
              <div className="flex items-center gap-3">
                <IconBadge icon={ShieldCheck} tone="emerald" />
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {finikConfigured ? t('editFinik') : t('configureFinik')}
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5">{t('finikModalSubtitle')}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowFinikModal(false)
                  setFinikForm({ merchantId: '' })
                  setShowMerchantId(false)
                }}
                className="shrink-0 rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Security notice */}
            <div className="flex items-start gap-2.5 p-3.5 bg-blue-50 border border-blue-100 rounded-2xl mb-5">
              <ShieldCheck className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <p className="text-xs text-blue-700">{t('finikSecurityNotice')}</p>
            </div>

            <div className="space-y-4">
              {finikConfigured && finikInfo?.merchantId && (
                <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-100">
                  <p className="text-xs text-gray-500 mb-1">{t('finikCurrentId')}</p>
                  <p className="font-mono text-sm text-gray-800 tracking-wider">
                    {'•'.repeat(Math.max(0, (finikInfo.merchantId.length ?? 6) - 4))}
                    {finikInfo.merchantId.slice(-4)}
                  </p>
                </div>
              )}
              <div>
                <label className={labelClass}>
                  {finikConfigured ? t('finikNewId') : 'Merchant ID'}
                </label>
                <div className="relative">
                  <input
                    type={showMerchantId ? 'text' : 'password'}
                    value={finikForm.merchantId}
                    onChange={(e) => setFinikForm((f) => ({ ...f, merchantId: e.target.value }))}
                    placeholder={t('finikMerchantIdPlaceholder')}
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full border border-gray-200 rounded-2xl px-4 py-3 pr-11 text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none font-mono tracking-widest"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMerchantId((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    tabIndex={-1}
                  >
                    {showMerchantId ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-gray-400 mt-1">{t('finikMerchantIdHint')}</p>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setShowFinikModal(false)
                  setFinikForm({ merchantId: '' })
                  setShowMerchantId(false)
                }}
                className={buttonClass('secondary', true)}
              >
                {t('close')}
              </button>
              <button
                onClick={handleSaveFinik}
                disabled={savingFinik || !finikForm.merchantId.trim()}
                className={buttonClass('primary', true)}
              >
                {savingFinik ? (
                  <Spinner size="sm" className="!text-white" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                {finikConfigured ? t('finikUpdate') : t('finikConnect')}
              </button>
            </div>
          </ModalBody>
        </Modal>
      )}
    </>
  )
}
