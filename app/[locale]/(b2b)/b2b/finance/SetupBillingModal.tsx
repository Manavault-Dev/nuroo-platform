'use client'

import { Spinner } from '@/components/ui/Spinner'
import { X, Repeat } from 'lucide-react'
import { IconBadge } from '@/components/ui/soft'
import { inputClass, labelClass, selectClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { Modal, ModalBody } from '@/components/ui/Modal'
import type { FinanceCtx } from './useFinancePage'

export function SetupBillingModal({ ctx }: { ctx: FinanceCtx }) {
  const {
    billingProfileForm,
    children,
    creatingProfile,
    handleCreateBillingProfile,
    setBillingProfileForm,
    setShowSetupBillingModal,
    showSetupBillingModal,
    t,
  } = ctx

  return (
    <>
      {/* ── SETUP BILLING PROFILE MODAL ────────────────────────────────── */}
      {showSetupBillingModal && (
        <Modal>
          <ModalBody pad="full">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <IconBadge icon={Repeat} tone="violet" />
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{t('setupMonthlyPayment')}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{t('setupMonthlyPaymentHint')}</p>
                </div>
              </div>
              <button
                onClick={() => setShowSetupBillingModal(false)}
                className="shrink-0 rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className={labelClass}>{t('child')}</label>
                <select
                  value={billingProfileForm.childId}
                  onChange={(e) =>
                    setBillingProfileForm((f) => ({ ...f, childId: e.target.value }))
                  }
                  className={selectClass}
                >
                  <option value="">—</option>
                  {children
                    .filter((c) => c.parentId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t('monthlyAmount')} (KGS)</label>
                <input
                  type="number"
                  min="1"
                  value={billingProfileForm.amount}
                  onChange={(e) => setBillingProfileForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="4000"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>
                  {t('dueDayOfMonth')} <span className="text-gray-400 font-normal">(1–28)</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={billingProfileForm.dueDayOfMonth}
                  onChange={(e) =>
                    setBillingProfileForm((f) => ({ ...f, dueDayOfMonth: e.target.value }))
                  }
                  className={inputClass}
                />
                <p className="text-xs text-gray-400 mt-1">{t('dueDayHint')}</p>
              </div>
              <div>
                <label className={labelClass}>{t('optionalNote')}</label>
                <input
                  type="text"
                  value={billingProfileForm.note}
                  onChange={(e) => setBillingProfileForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder={t('billingNoteHint')}
                  className={inputClass}
                />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowSetupBillingModal(false)}
                className={buttonClass('secondary', true)}
              >
                {t('cancelInvoice')}
              </button>
              <button
                onClick={handleCreateBillingProfile}
                disabled={
                  creatingProfile ||
                  !billingProfileForm.childId ||
                  !billingProfileForm.amount ||
                  !billingProfileForm.dueDayOfMonth ||
                  !children.find((c) => c.id === billingProfileForm.childId)?.parentId
                }
                className={buttonClass('primary', true)}
              >
                {creatingProfile && <Spinner size="sm" className="!text-white" />}
                <Repeat className="w-4 h-4" />
                {t('saveProfile')}
              </button>
            </div>
          </ModalBody>
        </Modal>
      )}
    </>
  )
}
