'use client'

import { Spinner } from '@/components/ui/Spinner'
import {
  CheckCircle,
  Clock,
  AlertCircle,
  TrendingUp,
  Plus,
  X,
  RefreshCw,
  Repeat,
} from 'lucide-react'
import { primaryButtonClass, secondaryButtonClass } from '@/components/ui/soft'
import type { FinanceCtx } from './useFinancePage'
import { SummaryCard } from './financeHelpers'

export function PaymentsSummary({ ctx }: { ctx: FinanceCtx }) {
  const {
    billingProfiles,
    generateInvoicesMessage,
    generatingInvoices,
    handleGenerateInvoices,
    handleOpenCreateInvoice,
    invoiceActivePlans,
    invoiceOutstanding,
    invoiceOverdueCount,
    invoicePendingCount,
    invoices,
    setGenerateInvoicesMessage,
    setShowSetupBillingModal,
    t,
  } = ctx

  return (
    <>
      {/* Stats row */}
      {(billingProfiles.length > 0 || invoices.length > 0) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <SummaryCard
            icon={<Repeat className="w-5 h-5 text-primary-500" />}
            value={invoiceActivePlans}
            label={t('activePlans')}
            valueClass="text-primary-600"
          />
          <SummaryCard
            icon={<Clock className="w-5 h-5 text-amber-500" />}
            value={invoicePendingCount}
            label={t('pendingInvoicesLabel')}
            valueClass="text-amber-600"
          />
          <SummaryCard
            icon={<AlertCircle className="w-5 h-5 text-red-500" />}
            value={invoiceOverdueCount}
            label={t('overdueCount')}
            valueClass="text-red-600"
          />
          <SummaryCard
            icon={<TrendingUp className="w-5 h-5 text-gray-500" />}
            value={invoiceOutstanding.toLocaleString('ru-RU')}
            label={t('outstanding')}
            valueClass="text-gray-900"
          />
        </div>
      )}

      {/* Action bar */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <button
          onClick={handleGenerateInvoices}
          disabled={generatingInvoices}
          className={`${secondaryButtonClass} disabled:opacity-50`}
          title={t('generateInvoicesTitle')}
        >
          {generatingInvoices ? <Spinner size="sm" /> : <RefreshCw className="w-4 h-4" />}
          {t('generateInvoices')}
        </button>
        <button onClick={() => setShowSetupBillingModal(true)} className={primaryButtonClass}>
          <Repeat className="w-4 h-4" />
          {t('setupMonthlyPayment')}
        </button>
        <button onClick={handleOpenCreateInvoice} className={secondaryButtonClass}>
          <Plus className="w-4 h-4" />
          {t('createOneTimeInvoice')}
        </button>
      </div>
      {generateInvoicesMessage && (
        <div
          className={`mb-5 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
            generateInvoicesMessage.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : generateInvoicesMessage.type === 'success'
                ? 'border-green-200 bg-green-50 text-green-700'
                : 'border-blue-200 bg-blue-50 text-blue-700'
          }`}
        >
          {generateInvoicesMessage.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          ) : (
            <CheckCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          )}
          <span>{generateInvoicesMessage.text}</span>
          <button
            onClick={() => setGenerateInvoicesMessage(null)}
            className="ml-auto opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  )
}
