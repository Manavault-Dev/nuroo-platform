'use client'

import { Spinner } from '@/components/ui/Spinner'
import { AlertCircle, Plus, X } from 'lucide-react'
import { IconBadge } from '@/components/ui/soft'
import { inputClass, labelClass, selectClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { Modal, ModalBody } from '@/components/ui/Modal'
import type { FinanceCtx } from './useFinancePage'
import { tomorrowDate } from './financeHelpers'

export function OneTimeInvoiceModal({ ctx }: { ctx: FinanceCtx }) {
  const {
    children,
    createInvoiceError,
    creatingInvoice,
    handleCloseCreateInvoice,
    handleCreateInvoice,
    invoiceForm,
    setInvoiceForm,
    showCreateInvoice,
    t,
  } = ctx

  return (
    <>
      {/* ── ONE-TIME INVOICE MODAL (ADVANCED / SECONDARY) ───────────────── */}
      {showCreateInvoice && (
        <Modal>
          <ModalBody pad="full">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <IconBadge icon={Plus} tone="sky" />
                <h3 className="text-lg font-bold text-gray-900">{t('createOneTimeInvoice')}</h3>
              </div>
              <button
                onClick={handleCloseCreateInvoice}
                className="shrink-0 rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-gray-400 mb-4">{t('oneTimeInvoiceHint')}</p>
            <div className="space-y-4">
              <div>
                <label className={labelClass}>{t('child')}</label>
                <select
                  value={invoiceForm.childId}
                  onChange={(e) => setInvoiceForm((f) => ({ ...f, childId: e.target.value }))}
                  className={selectClass}
                >
                  <option value="">—</option>
                  {children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>{t('invoiceAmount')} (KGS)</label>
                <input
                  type="number"
                  min="1"
                  value={invoiceForm.amount}
                  onChange={(e) => setInvoiceForm((f) => ({ ...f, amount: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>{t('invoiceDescription')}</label>
                <input
                  type="text"
                  value={invoiceForm.description}
                  onChange={(e) => setInvoiceForm((f) => ({ ...f, description: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>{t('invoiceDueDate')}</label>
                <input
                  type="date"
                  min={tomorrowDate()}
                  value={invoiceForm.dueDate}
                  onChange={(e) => setInvoiceForm((f) => ({ ...f, dueDate: e.target.value }))}
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-gray-400">{t('invoiceDueDateHint')}</p>
              </div>
            </div>
            {createInvoiceError && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{createInvoiceError}</span>
              </div>
            )}
            <div className="flex gap-3 mt-6">
              <button onClick={handleCloseCreateInvoice} className={buttonClass('secondary', true)}>
                {t('cancelInvoice')}
              </button>
              <button
                onClick={handleCreateInvoice}
                disabled={
                  creatingInvoice ||
                  !invoiceForm.childId ||
                  !invoiceForm.amount ||
                  !invoiceForm.dueDate ||
                  !children.find((c) => c.id === invoiceForm.childId)?.parentId
                }
                className={buttonClass('primary', true)}
              >
                {creatingInvoice && <Spinner size="sm" className="!text-white" />}
                <Plus className="w-4 h-4" />
                {t('createInvoice')}
              </button>
            </div>
          </ModalBody>
        </Modal>
      )}
    </>
  )
}
