'use client'

import {
  BarChart3,
  Users,
  UserX,
  Loader2,
  TrendingUp,
  Target,
  BookOpen,
  Download,
} from 'lucide-react'
import { useReportsContent } from './content/useReportsContent'

export function ReportsContent() {
  const ctx = useReportsContent()
  const {
    t,
    authLoading,
    profile,
    data,
    loading,
    error,
    days,
    setDays,
    exportingPdf,
    handleDownloadCsv,
    canDownloadPdf,
    handleDownloadPdf,
  } = ctx

  if (authLoading || (loading && !data)) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-10 h-10 animate-spin text-primary-600" />
      </div>
    )
  }

  if (!profile?.organizations?.length) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl">
          {t('noOrg')}
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm text-gray-600">{t('period')}</span>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-xl border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          >
            <option value={7}>7 {t('days')}</option>
            <option value={30}>30 {t('days')}</option>
          </select>
          {loading && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
          {data && (
            <>
              <button
                onClick={handleDownloadCsv}
                data-print-hide
                className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-xl border border-gray-300 bg-white hover:bg-gray-50 transition-colors"
              >
                <Download className="w-4 h-4" />
                {t('downloadCsv')}
              </button>
              <button
                onClick={handleDownloadPdf}
                data-print-hide
                disabled={!canDownloadPdf || exportingPdf}
                title={!canDownloadPdf ? t('pdfNoData') : undefined}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-xl border transition-colors ${
                  !canDownloadPdf || exportingPdf
                    ? 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'
                    : 'border-gray-300 bg-white hover:bg-gray-50'
                }`}
              >
                {exportingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {exportingPdf ? t('preparingPdf') : t('downloadPdf')}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl">
          {error}
        </div>
      )}

      {!loading && !data && !error && (
        <div className="bg-gray-50 rounded-xl p-16 text-center">
          <BarChart3 className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">{t('noChildren')}</p>
        </div>
      )}

      {data && (
        <div className="space-y-8">
          <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Target className="w-5 h-5 text-primary-600" />
              {t('childCompletion')}
            </h2>
            {data.childCompletion.length === 0 ? (
              <p className="text-gray-500">{t('noChildren')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-gray-600">
                      <th className="py-2 pr-4">{t('child')}</th>
                      <th className="py-2 pr-4">{t('parent')}</th>
                      <th className="py-2 pr-4 text-right">{t('tasks')}</th>
                      <th className="py-2 pr-4 text-right">{t('percent')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.childCompletion.map((row) => (
                      <tr key={row.childId} className="border-b border-gray-100">
                        <td className="py-3 font-medium text-gray-900">
                          {row.childName || (
                            <span className="text-amber-500 italic">{t('unnamed')}</span>
                          )}
                        </td>
                        <td className="py-3 text-gray-600">
                          {row.parentName && row.parentName.trim() ? (
                            row.parentName
                          ) : (
                            <span className="text-amber-500 italic">{t('unnamed')}</span>
                          )}
                        </td>
                        <td className="py-3 text-right text-gray-600">
                          {row.completedTasks} / {row.totalTasks}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={
                              row.percent >= 70
                                ? 'text-green-600 font-medium'
                                : row.percent >= 40
                                  ? 'text-amber-600'
                                  : 'text-red-600 font-medium'
                            }
                          >
                            {row.percent}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Users className="w-5 h-5 text-primary-600" />
              {t('groupCompletion')}
            </h2>
            {data.groupCompletion.length === 0 ? (
              <div className="text-gray-500 space-y-1">
                <p>{t('noGroups')}</p>
                <p className="text-sm">{t('noGroupsHint')}</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.groupCompletion.map((g) => (
                  <div
                    key={g.ownerId ? `${g.ownerId}_${g.groupId}` : g.groupId}
                    className="border border-gray-200 rounded-xl p-4 bg-gray-50/50"
                  >
                    <div className="font-medium text-gray-900">{g.groupName}</div>
                    {g.specialistName && (
                      <div className="text-xs text-gray-500 mt-0.5">
                        {t('specialist')}: {g.specialistName}
                      </div>
                    )}
                    <div className="text-sm text-gray-600 mt-1">
                      {t('childrenCount')}: {g.childCount}
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-sm text-gray-600">
                        {g.completedTasks} / {g.totalTasks} {t('tasks')}
                      </span>
                      <span
                        className={
                          g.percent >= 70
                            ? 'text-green-600 font-semibold'
                            : g.percent >= 40
                              ? 'text-amber-600'
                              : 'text-red-600 font-semibold'
                        }
                      >
                        {g.percent}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary-600" />
              {t('topParents')}
            </h2>
            {data.topParents.length === 0 ? (
              <p className="text-gray-500">{t('noActivity')}</p>
            ) : (
              <ul className="space-y-3">
                {data.topParents.map((p, i) => (
                  <li
                    key={p.parentUserId}
                    className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">
                        {i + 1}
                      </span>
                      <span className="font-medium text-gray-900">
                        {p.parentName && p.parentName.trim() ? (
                          p.parentName
                        ) : (
                          <span className="text-amber-500 italic">{t('unnamed')}</span>
                        )}
                      </span>
                    </span>
                    <span className="text-sm text-gray-600">
                      {t('completed')}: {p.completedLast7} ({t('last7Compact')}) /{' '}
                      {p.completedLast30} ({t('last30Compact')})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <UserX className="w-5 h-5 text-amber-600" />
              {t('lowActivity')}
            </h2>
            {data.lowActivity.length === 0 ? (
              <p className="text-green-600">{t('noLowActivity')}</p>
            ) : (
              <>
                <p className="text-sm text-gray-600 mb-3">{t('lowActivityDesc')}</p>
                <ul className="space-y-2">
                  {data.lowActivity.map((p) => (
                    <li
                      key={p.parentUserId}
                      className="flex items-center justify-between py-2 px-3 rounded-xl bg-amber-50 border border-amber-100"
                    >
                      <span className="font-medium text-gray-900">
                        {p.parentName && p.parentName.trim() ? (
                          p.parentName
                        ) : (
                          <span className="text-amber-500 italic">{t('unnamed')}</span>
                        )}
                      </span>
                      <span className="text-sm text-amber-700">
                        {t('completed')}: 0 ({t('last7Compact')}) / {p.completedLast30} (
                        {t('last30Compact')})
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {data.contentActivity && (
            <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-primary-600" />
                {t('contentActivity')}
              </h2>
              <div className="grid gap-4 sm:grid-cols-3 mb-4">
                <div className="bg-gray-50 rounded-xl p-4 text-center">
                  <div className="text-2xl font-bold text-primary-600">
                    {data.contentActivity.totalCompleted}
                  </div>
                  <div className="text-sm text-gray-600">{t('totalCompleted')}</div>
                </div>
                <div className="bg-gray-50 rounded-xl p-4 text-center">
                  <div className="text-2xl font-bold text-green-600">
                    {data.contentActivity.completedLast7Days}
                  </div>
                  <div className="text-sm text-gray-600">{t('last7Days')}</div>
                </div>
                <div className="bg-gray-50 rounded-xl p-4 text-center">
                  <div className="text-2xl font-bold text-blue-600">
                    {data.contentActivity.completedLast30Days}
                  </div>
                  <div className="text-sm text-gray-600">{t('last30Days')}</div>
                </div>
              </div>
              {data.contentActivity.byChild.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-2">{t('byChild')}</h3>
                  <div className="space-y-2">
                    {data.contentActivity.byChild.slice(0, 10).map((item) => (
                      <div
                        key={item.childId}
                        className="flex items-center justify-between py-2 px-3 rounded-xl bg-gray-50"
                      >
                        <span className="text-sm text-gray-700">{item.childId}</span>
                        <span className="text-sm font-medium text-primary-600">
                          {item.count} {t('tasks')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
