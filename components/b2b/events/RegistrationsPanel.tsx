'use client'

import { Users, Loader2, X, Download, ChevronLeft } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { OrgEvent, Registration } from '@/components/b2b/events/eventsModel'

export function RegistrationsPanel({
  event: ev,
  regs,
  loading,
  onClose,
  onExport,
}: {
  event: OrgEvent
  regs: Registration[]
  loading: boolean
  onClose: () => void
  onExport: () => void
}) {
  return (
    <Modal size="xl" layer="z-[100]">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 dark:border-gray-800 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white line-clamp-1">
              {ev.title}
            </h2>
          </div>
          <p className="text-xs text-gray-400 mt-0.5 pl-8">Список зарегистрированных участников</p>
        </div>
        <div className="flex items-center gap-2">
          {regs.length > 0 && (
            <button
              onClick={onExport}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="overflow-y-auto flex-1 px-6 py-4">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
          </div>
        ) : regs.length === 0 ? (
          <div className="text-center py-16">
            <Users className="w-10 h-10 text-gray-200 dark:text-gray-700 mx-auto mb-3" />
            <p className="text-sm text-gray-500 font-medium">Пока никто не зарегистрировался</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-400 font-semibold uppercase tracking-wide border-b border-gray-100 dark:border-gray-800">
                <th className="pb-3 pr-4">Имя</th>
                <th className="pb-3 pr-4">Email</th>
                <th className="pb-3 pr-4">Телефон</th>
                <th className="pb-3 text-right">Дата</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 dark:divide-gray-800/60">
              {regs.map((r) => (
                <tr
                  key={r.uid}
                  className="hover:bg-gray-50 dark:hover:bg-gray-900/40 transition-colors"
                >
                  <td className="py-3 pr-4 font-medium text-gray-900 dark:text-white whitespace-nowrap">
                    {r.displayName ?? '—'}
                  </td>
                  <td className="py-3 pr-4 text-gray-500 dark:text-gray-400">{r.email ?? '—'}</td>
                  <td className="py-3 pr-4 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    {r.phone ?? '—'}
                  </td>
                  <td className="py-3 text-right text-gray-400 tabular-nums text-xs whitespace-nowrap">
                    {new Date(r.registeredAt).toLocaleDateString('ru-RU', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {!loading && regs.length > 0 && (
        <div className="px-6 py-3 border-t border-gray-100 dark:border-gray-800 shrink-0 bg-gray-50 dark:bg-gray-900/50 rounded-b-2xl">
          <p className="text-xs text-gray-400">
            Всего зарегистрировано:{' '}
            <span className="font-semibold text-gray-600 dark:text-gray-300">{regs.length}</span>
            {ev.spotsTotal > 0 ? ` из ${ev.spotsTotal}` : ''}
          </p>
        </div>
      )}
    </Modal>
  )
}
