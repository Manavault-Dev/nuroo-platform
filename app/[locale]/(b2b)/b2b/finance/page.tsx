'use client'

import { PageSpinner, Spinner } from '@/components/ui/Spinner'
import { InvoiceReportCard } from '@/components/b2b/InvoiceReportCard'
import { ReminderSwitch } from '@/components/b2b/ReminderSwitch'
import { ReconciliationCard } from '@/components/b2b/ReconciliationCard'
import {
  Wallet,
  Users,
  AlertCircle,
  Save,
  AlertTriangle,
  Settings,
  ShieldCheck,
  Pencil,
} from 'lucide-react'
import { PlanGate } from '@/components/b2b/PlanGate'
import { EmptyState as SoftEmptyState } from '@/components/ui/soft'
import { PaymentsSection } from './PaymentsSection'
import { SetupBillingModal } from './SetupBillingModal'
import { FinikConfigModal } from './FinikConfigModal'
import { OneTimeInvoiceModal } from './OneTimeInvoiceModal'
import { useFinancePage } from './useFinancePage'

export default function FinancePage() {
  const ctx = useFinancePage()
  const {
    t,
    orgId,
    isLoading,
    activeTab,
    visibleTabs,
    attendanceDate,
    setAttendanceDate,
    attendanceRecords,
    loadingAttendance,
    savingAttendance,
    pendingAttendance,
    saveError,
    setSaveError,
    finikConfigured,
    finikInfo,
    setHistoryFor,
    branchFilter,
    saveAttendance,
    setAttendancePending,
    handleOpenFinikModal,
    handleTabChange,
  } = ctx

  if (isLoading) return <PageSpinner />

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
                {tab === 'attendance' ? (
                  <Users className="w-4 h-4" />
                ) : (
                  <Wallet className="w-4 h-4" />
                )}
                {tab === 'attendance' ? t('attendance') : t('fees')}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'attendance' && (
          <div>
            {saveError && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{saveError}</span>
                <button
                  onClick={() => setSaveError(null)}
                  className="ml-auto text-red-400 hover:text-red-600"
                >
                  ×
                </button>
              </div>
            )}
            <div className="flex items-center gap-3 mb-6">
              <label className="text-sm font-medium text-gray-700">{t('date')}:</label>
              <input
                type="date"
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm shadow-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
              />
            </div>

            {loadingAttendance ? (
              <div className="flex justify-center py-16">
                <Spinner size="lg" />
              </div>
            ) : attendanceRecords.length === 0 ? (
              <SoftEmptyState icon={Users} tone="sky" title={t('noChildren')} />
            ) : (
              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-3 text-left font-semibold text-gray-700">
                          {t('child')}
                        </th>
                        <th className="px-4 py-3 text-left font-semibold text-gray-700">
                          {t('status')}
                        </th>
                        <th className="px-4 py-3 text-left font-semibold text-gray-700">
                          {t('note')}
                        </th>
                        <th className="px-4 py-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {attendanceRecords.map((record) => {
                        const pending = pendingAttendance.get(record.childId) ?? {
                          status: record.status,
                          note: record.note ?? '',
                        }
                        const isSaving = savingAttendance === record.childId
                        return (
                          <tr key={record.childId} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-3 font-medium text-gray-900">
                              {record.childName}
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={pending.status ?? ''}
                                onChange={(e) =>
                                  setAttendancePending(record.childId, 'status', e.target.value)
                                }
                                className="border border-gray-300 rounded-lg px-2 py-1 text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                              >
                                <option value="">{t('notMarked')}</option>
                                <option value="present">{t('present')}</option>
                                <option value="absent">{t('absent')}</option>
                                <option value="late">{t('late')}</option>
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="text"
                                value={pending.note}
                                onChange={(e) =>
                                  setAttendancePending(record.childId, 'note', e.target.value)
                                }
                                className="w-full border border-gray-300 rounded-lg px-2 py-1 text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                                placeholder={t('note')}
                              />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                onClick={() => saveAttendance(record)}
                                disabled={isSaving || !pending.status}
                                className="inline-flex min-h-[36px] items-center gap-1.5 px-4 py-1.5 bg-primary-600 text-white rounded-xl text-xs font-semibold hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                              >
                                {isSaving ? (
                                  <Spinner size="sm" className="!text-white" />
                                ) : (
                                  <Save className="w-3 h-3" />
                                )}
                                {t('save')}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex flex-wrap gap-4 text-xs text-gray-600">
                  {(
                    [
                      { status: 'present', cls: 'text-green-600', label: t('present') },
                      { status: 'absent', cls: 'text-red-600', label: t('absent') },
                      { status: 'late', cls: 'text-yellow-600', label: t('late') },
                    ] as const
                  ).map(({ status, cls, label }) => (
                    <span key={status}>
                      <span className={`font-semibold ${cls}`}>
                        {attendanceRecords.filter((r) => r.status === status).length}
                      </span>{' '}
                      {label}
                    </span>
                  ))}
                  <span>
                    <span className="font-semibold text-gray-500">
                      {attendanceRecords.filter((r) => !r.status).length}
                    </span>{' '}
                    {t('notMarked')}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'invoices' && (
          <div>
            {orgId && <ReminderSwitch orgId={orgId} />}
            {orgId && finikConfigured !== false && (
              <ReconciliationCard orgId={orgId} onOpenInvoice={setHistoryFor} />
            )}
            {orgId && <InvoiceReportCard orgId={orgId} branchId={branchFilter || undefined} />}

            {/* Finik status banner */}
            {finikConfigured === false && (
              <div className="mb-6 flex items-start gap-4 p-4 bg-amber-50 border border-amber-200 rounded-2xl">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-amber-800">{t('finikNotConfigured')}</p>
                  <p className="text-xs text-amber-700 mt-0.5">{t('finikNotConfiguredHint')}</p>
                </div>
                <button
                  onClick={handleOpenFinikModal}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-medium hover:bg-amber-700 transition-colors"
                >
                  <Settings className="w-3.5 h-3.5" />
                  {t('configureFinik')}
                </button>
              </div>
            )}
            {finikConfigured === true && finikInfo && (
              <div className="mb-6 flex items-center gap-3 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-2xl">
                <ShieldCheck className="w-5 h-5 text-green-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-green-800">{t('finikConnected')}</p>
                  {finikInfo.merchantId && (
                    <p className="text-xs text-green-600 font-mono mt-0.5">
                      ID: {'•'.repeat(Math.max(0, (finikInfo.merchantId.length ?? 6) - 4))}
                      {finikInfo.merchantId.slice(-4)}
                    </p>
                  )}
                </div>
                {finikInfo.configuredAt && (
                  <span className="text-xs text-green-500 shrink-0">
                    {new Date(finikInfo.configuredAt).toLocaleDateString('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                )}
                <button
                  onClick={handleOpenFinikModal}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 border border-green-300 text-green-700 rounded-lg text-xs font-medium hover:bg-green-100 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {t('editFinik')}
                </button>
              </div>
            )}

            <PaymentsSection ctx={ctx} />

            <SetupBillingModal ctx={ctx} />

            <FinikConfigModal ctx={ctx} />

            <OneTimeInvoiceModal ctx={ctx} />
          </div>
        )}
      </div>
    </PlanGate>
  )
}
