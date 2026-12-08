'use client'

import { PageSpinner } from '@/components/ui/Spinner'
import { Wallet, Receipt, BarChart3 } from 'lucide-react'
import { PlanGate } from '@/components/b2b/PlanGate'
import { ExpensesTab } from '@/components/b2b/expenses/ExpensesTab'
import { SummaryTab } from '@/components/b2b/expenses/SummaryTab'
import { PaymentBoard } from '@/components/b2b/payments/PaymentBoard'
import { useFinancePage } from './useFinancePage'

export default function FinancePage() {
  const ctx = useFinancePage()
  const { t, orgId, isLoading, activeTab, visibleTabs, branchFilter, handleTabChange } = ctx

  // a person who is not an admin is on their way to the attendance page
  if (isLoading || !ctx.isAdmin) return <PageSpinner />

  return (
    <PlanGate feature="org_finance">
      <div className="p-4 sm:p-6 lg:p-8">
        {visibleTabs.length > 1 && (
          <div className="mb-6 flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl bg-gray-100 p-1.5">
            {visibleTabs.map((tab) => (
              <button
                key={tab}
                onClick={() => handleTabChange(tab)}
                className={`flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-xl px-5 py-2 text-sm font-semibold transition-all ${
                  activeTab === tab
                    ? 'bg-white text-primary-700 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab === 'expenses' ? (
                  <Receipt className="w-4 h-4" />
                ) : tab === 'summary' ? (
                  <BarChart3 className="w-4 h-4" />
                ) : (
                  <Wallet className="w-4 h-4" />
                )}
                {tab === 'expenses'
                  ? t('expenses.tab')
                  : tab === 'summary'
                    ? t('expenses.summary.tab')
                    : t('fees')}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'expenses' && orgId && (
          <ExpensesTab
            orgId={orgId}
            branches={ctx.branches}
            branchFilter={branchFilter}
            onBranchChange={ctx.setBranchFilter}
          />
        )}

        {activeTab === 'summary' && orgId && (
          <SummaryTab
            orgId={orgId}
            branches={ctx.branches}
            branchFilter={branchFilter}
            onBranchChange={ctx.setBranchFilter}
          />
        )}

        {activeTab === 'invoices' && orgId && (
          <PaymentBoard
            orgId={orgId}
            branches={ctx.branches}
            branchFilter={branchFilter}
            onBranchChange={ctx.setBranchFilter}
          />
        )}
      </div>
    </PlanGate>
  )
}
