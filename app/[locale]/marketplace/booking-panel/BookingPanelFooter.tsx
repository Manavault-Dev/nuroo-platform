'use client'

import type { BookingPanelCtx } from './useBookingPanel'

export function BookingPanelFooter({ ctx }: { ctx: BookingPanelCtx }) {
  const { canProceed, selectedDate, selectedSlot, setStep, step } = ctx

  return (
    <>
      {/* ── Footer ── */}
      {step === 'pick' && (
        <div className="flex-shrink-0 p-4 border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-950">
          <button
            disabled={!canProceed}
            onClick={() => setStep('confirm')}
            className={`w-full py-3.5 rounded-xl text-sm font-semibold transition-all ${
              canProceed
                ? 'bg-primary-600 hover:bg-primary-700 text-white'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-not-allowed'
            }`}
          >
            {!selectedDate ? 'Выберите дату' : !selectedSlot ? 'Выберите время' : 'Продолжить'}
          </button>
        </div>
      )}
    </>
  )
}
