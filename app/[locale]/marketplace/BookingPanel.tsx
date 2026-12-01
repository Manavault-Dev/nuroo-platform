'use client'

import { BookingPanelHeader } from './booking-panel/BookingPanelHeader'
import { BookingDoneStep } from './booking-panel/BookingDoneStep'
import { BookingPickStep } from './booking-panel/BookingPickStep'
import { BookingConfirmStep } from './booking-panel/BookingConfirmStep'
import { BookingPanelFooter } from './booking-panel/BookingPanelFooter'
import { useBookingPanel } from './booking-panel/useBookingPanel'
import { PanelOrg } from './booking-panel/bookingPanelHelpers'

export function BookingPanel(props: { org: PanelOrg; locale: string; onClose: () => void }) {
  const ctx = useBookingPanel(props)
  const { onClose, step, setStep, booking, handleBook } = ctx

  // ─── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Mobile backdrop */}
      <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={onClose} />

      <aside
        className="
        fixed right-0 top-0 bottom-0 z-50
        w-full sm:w-[420px] flex flex-col
        bg-white dark:bg-gray-950
        shadow-2xl
        lg:static lg:z-auto lg:w-auto
        lg:sticky lg:top-24
        lg:h-[calc(100vh-7rem)]
        lg:rounded-2xl
        lg:border lg:border-gray-200 lg:dark:border-gray-800
        overflow-hidden
      "
      >
        <BookingPanelHeader ctx={ctx} />

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto">
          <BookingDoneStep ctx={ctx} />

          <BookingPickStep ctx={ctx} />

          <BookingConfirmStep ctx={ctx} />
        </div>

        <BookingPanelFooter ctx={ctx} />

        {step === 'confirm' && (
          <div className="flex-shrink-0 p-4 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-950 flex gap-2">
            <button
              onClick={() => setStep('pick')}
              className="flex-shrink-0 px-4 py-3.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 transition-colors"
            >
              Назад
            </button>
            <button
              disabled={booking}
              onClick={handleBook}
              className="flex-1 py-3.5 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white text-sm font-semibold transition-all"
            >
              {booking ? 'Оформляем запись…' : 'Подтвердить запись'}
            </button>
          </div>
        )}
      </aside>
    </>
  )
}
