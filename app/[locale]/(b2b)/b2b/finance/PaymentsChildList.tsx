'use client'

import { Spinner } from '@/components/ui/Spinner'
import { canRefund, refundedTotal } from '@/lib/b2b/refunds'
import { sourceLabelKey } from '@/lib/b2b/invoiceHistory'
import { Copy, X, Repeat, History, Receipt as ReceiptIcon, Undo2 } from 'lucide-react'
import { primaryButtonClass, EmptyState as SoftEmptyState } from '@/components/ui/soft'
import type { FinanceCtx } from './useFinancePage'

export function PaymentsChildList({ ctx }: { ctx: FinanceCtx }) {
  const {
    cancellingInvoice,
    childPaymentGroups,
    copiedId,
    expandedChild,
    handleCancelInvoice,
    handleCopyLink,
    handleUpdateBillingProfile,
    loadingChildren,
    loadingInvoices,
    loadingProfiles,
    setBillingProfileForm,
    setExpandedChild,
    setHistoryFor,
    setReceiptFor,
    setRefundFor,
    setShowSetupBillingModal,
    t,
    updatingProfile,
  } = ctx

  return (
    <>
      {/* Per-child unified list */}
      {loadingProfiles || loadingInvoices || loadingChildren ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : childPaymentGroups.length === 0 ? (
        <SoftEmptyState
          icon={Repeat}
          tone="emerald"
          title={t('noPaymentsYet')}
          hint={t('noPaymentsHint')}
          action={
            <button onClick={() => setShowSetupBillingModal(true)} className={primaryButtonClass}>
              <Repeat className="w-4 h-4" />
              {t('setupMonthlyPayment')}
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {childPaymentGroups.map(({ child, profile, childInvoices: cInvoices }) => {
            const isExpanded = expandedChild === child.id
            const hasMore = cInvoices.length > 3
            const visibleInvoices = isExpanded ? cInvoices : cInvoices.slice(0, 3)
            const profileStatusCfg = profile
              ? ({
                  active: {
                    cls: 'bg-green-100 text-green-700',
                    label: t('profileStatusActive'),
                  },
                  paused: {
                    cls: 'bg-yellow-100 text-yellow-700',
                    label: t('profileStatusPaused'),
                  },
                  canceled: {
                    cls: 'bg-gray-100 text-gray-500',
                    label: t('profileStatusCanceled'),
                  },
                }[profile.status] ?? {
                  cls: 'bg-gray-100 text-gray-500',
                  label: profile.status,
                })
              : null
            const isPauseUpdating =
              updatingProfile?.id === (profile?.id ?? '') && updatingProfile?.action === 'pause'
            const isResumeUpdating =
              updatingProfile?.id === (profile?.id ?? '') && updatingProfile?.action === 'resume'
            const isCancelUpdating =
              updatingProfile?.id === (profile?.id ?? '') && updatingProfile?.action === 'cancel'
            const isAnyUpdating = updatingProfile?.id === (profile?.id ?? '')

            return (
              <div
                key={child.id}
                className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden"
              >
                {/* Child header */}
                <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100">
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-primary-100 to-sky-100 text-primary-700 flex items-center justify-center text-sm font-bold shrink-0">
                    {(child.name || '·')[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 truncate">
                      {child.name || t('noChild')}
                    </p>
                    {profile ? (
                      <p className="text-xs text-gray-500">
                        {profile.amount.toLocaleString('ru-RU')} {profile.currency}/{t('perMonth')}
                        {' · '}
                        {t('dueDayValue', { day: profile.dueDayOfMonth })}
                        {' · '}
                        {t('nextInvoiceDate')}:{' '}
                        {new Date(profile.nextInvoiceDate).toLocaleDateString('ru-RU', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </p>
                    ) : (
                      <p className="text-xs text-gray-400">{t('noProfile')}</p>
                    )}
                  </div>
                  {profileStatusCfg && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${profileStatusCfg.cls}`}
                    >
                      {profileStatusCfg.label}
                    </span>
                  )}
                  <div className="flex items-center gap-1 shrink-0">
                    {profile && profile.status === 'active' && (
                      <button
                        onClick={() => handleUpdateBillingProfile(profile.id, { status: 'paused' })}
                        disabled={isAnyUpdating}
                        className="px-2 py-1 border border-yellow-200 text-yellow-700 rounded-lg text-xs font-medium hover:bg-yellow-50 transition-colors disabled:opacity-40"
                      >
                        {isPauseUpdating ? <Spinner size="sm" /> : t('pauseProfile')}
                      </button>
                    )}
                    {profile && profile.status === 'paused' && (
                      <button
                        onClick={() => handleUpdateBillingProfile(profile.id, { status: 'active' })}
                        disabled={isAnyUpdating}
                        className="px-2 py-1 border border-green-200 text-green-700 rounded-lg text-xs font-medium hover:bg-green-50 transition-colors disabled:opacity-40"
                      >
                        {isResumeUpdating ? <Spinner size="sm" /> : t('resumeProfile')}
                      </button>
                    )}
                    {profile && profile.status !== 'canceled' && (
                      <button
                        onClick={() =>
                          handleUpdateBillingProfile(profile.id, { status: 'canceled' })
                        }
                        disabled={isAnyUpdating}
                        className="px-2 py-1 border border-red-200 text-red-600 rounded-lg text-xs font-medium hover:bg-red-50 transition-colors disabled:opacity-40"
                      >
                        {isCancelUpdating ? <Spinner size="sm" /> : t('cancelProfile')}
                      </button>
                    )}
                    {!profile && child.id && (
                      <button
                        onClick={() => {
                          setBillingProfileForm((f) => ({ ...f, childId: child.id }))
                          setShowSetupBillingModal(true)
                        }}
                        className="px-2 py-1 bg-primary-50 border border-primary-200 text-primary-700 rounded-lg text-xs font-medium hover:bg-primary-100 transition-colors"
                      >
                        {t('setupMonthlyPayment')}
                      </button>
                    )}
                  </div>
                </div>

                {/* Invoices for this child */}
                {cInvoices.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-gray-400 text-center italic">
                    {t('noInvoicesYet')}
                  </div>
                ) : (
                  <div>
                    <div className="divide-y divide-gray-50">
                      {visibleInvoices.map((invoice) => {
                        const isc: Record<string, { cls: string; label: string }> = {
                          upcoming: {
                            cls: 'bg-blue-100 text-blue-700',
                            label: t('statusUpcoming'),
                          },
                          pending: {
                            cls: 'bg-amber-100 text-amber-700',
                            label: t('statusPending'),
                          },
                          overdue: {
                            cls: 'bg-red-100 text-red-700',
                            label: t('statusOverdue'),
                          },
                          paid: {
                            cls: 'bg-green-100 text-green-700',
                            label: t('statusPaid'),
                          },
                          failed: {
                            cls: 'bg-red-100 text-red-700',
                            label: t('statusFailed'),
                          },
                          expired: {
                            cls: 'bg-gray-100 text-gray-500',
                            label: t('statusExpired'),
                          },
                          canceled: {
                            cls: 'bg-gray-100 text-gray-500',
                            label: t('statusCanceled'),
                          },
                        }
                        // Client-side effective status:
                        // - upcoming with dueDate in the past → show as pending (awaiting Finik upgrade)
                        // - pending with dueDate in the past → show as overdue
                        const todayStr = new Date().toISOString().split('T')[0]
                        const effectiveStatus =
                          invoice.status === 'upcoming' &&
                          invoice.dueDate &&
                          invoice.dueDate <= todayStr
                            ? 'pending'
                            : invoice.status === 'pending' &&
                                invoice.dueDate &&
                                invoice.dueDate < todayStr
                              ? 'overdue'
                              : invoice.status
                        const isCfg = isc[effectiveStatus] ?? {
                          cls: 'bg-gray-100 text-gray-500',
                          label: effectiveStatus,
                        }
                        return (
                          <div
                            key={invoice.id}
                            className={`flex items-center gap-3 px-4 py-2.5 text-sm ${effectiveStatus === 'overdue' ? 'bg-red-50/40' : ''}`}
                          >
                            <div className="flex-1 min-w-0">
                              <span className="text-gray-700 block truncate">
                                {invoice.periodStart
                                  ? new Date(invoice.periodStart + 'T00:00:00').toLocaleDateString(
                                      'ru-RU',
                                      {
                                        month: 'long',
                                        year: 'numeric',
                                      }
                                    )
                                  : invoice.description}
                              </span>
                              <span className="text-xs text-gray-400 flex items-center gap-1">
                                {invoice.billingProfileId && <Repeat className="w-3 h-3" />}
                                {new Date(invoice.dueDate + 'T00:00:00').toLocaleDateString(
                                  'ru-RU',
                                  { day: 'numeric', month: 'short', year: 'numeric' }
                                )}
                                {sourceLabelKey(invoice) !== 'sourceMonthly' && (
                                  <span>· {t(sourceLabelKey(invoice))}</span>
                                )}
                                {refundedTotal(invoice) > 0 && (
                                  <span className="text-amber-700">
                                    ·{' '}
                                    {t('refundedNote', {
                                      amount: refundedTotal(invoice).toLocaleString('ru-RU'),
                                    })}
                                  </span>
                                )}
                              </span>
                            </div>
                            <span className="font-semibold text-gray-800 shrink-0">
                              {invoice.amount.toLocaleString('ru-RU')} KGS
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${isCfg.cls}`}
                            >
                              {isCfg.label}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => setHistoryFor(invoice.id)}
                                aria-label={t('historyButton')}
                                title={t('historyButton')}
                                className="flex items-center p-1.5 border border-gray-200 text-gray-500 rounded-lg hover:bg-gray-50 transition-colors"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                              {effectiveStatus === 'paid' && (
                                <button
                                  onClick={() => setReceiptFor(invoice.id)}
                                  aria-label={t('receiptButton')}
                                  title={t('receiptButton')}
                                  className="flex items-center p-1.5 border border-gray-200 text-gray-500 rounded-lg hover:bg-gray-50 transition-colors"
                                >
                                  <ReceiptIcon className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canRefund(invoice) && (
                                <button
                                  onClick={() => setRefundFor(invoice)}
                                  aria-label={t('refundButton')}
                                  title={t('refundButton')}
                                  className="flex items-center p-1.5 border border-gray-200 text-gray-500 rounded-lg hover:bg-gray-50 transition-colors"
                                >
                                  <Undo2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {['pending', 'overdue'].includes(effectiveStatus) &&
                                invoice.paymentUrl && (
                                  <button
                                    onClick={() => handleCopyLink(invoice.id, invoice.paymentUrl!)}
                                    className="flex items-center gap-1 px-2 py-1 border border-gray-200 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-50 transition-colors"
                                  >
                                    <Copy className="w-3 h-3" />
                                    {copiedId === invoice.id ? '✓' : t('copyPaymentLink')}
                                  </button>
                                )}
                              {['pending', 'overdue', 'upcoming'].includes(effectiveStatus) && (
                                <button
                                  onClick={() => handleCancelInvoice(invoice.id)}
                                  disabled={cancellingInvoice === invoice.id}
                                  className="flex items-center gap-1 px-2 py-1 border border-red-200 text-red-600 rounded-lg text-xs font-medium hover:bg-red-50 transition-colors disabled:opacity-40"
                                >
                                  {cancellingInvoice === invoice.id ? (
                                    <Spinner size="sm" />
                                  ) : (
                                    <X className="w-3 h-3" />
                                  )}
                                  {t('cancelInvoice')}
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    {hasMore && (
                      <button
                        onClick={() => setExpandedChild(isExpanded ? null : child.id)}
                        className="w-full py-2 text-xs text-primary-600 font-medium hover:bg-primary-50 transition-colors border-t border-gray-100"
                      >
                        {isExpanded
                          ? t('hideInvoices')
                          : t('showAllInvoices', { count: cInvoices.length })}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
