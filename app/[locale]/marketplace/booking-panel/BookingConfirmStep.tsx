'use client'

import type { BookingPanelCtx } from './useBookingPanel'
import { DetailRow } from './bookingPanelHelpers'

export function BookingConfirmStep({ ctx }: { ctx: BookingPanelCtx }) {
  const { bookError, fmtDate, org, selectedService, selectedSlot, selectedSpec, step } = ctx

  return (
    <>
      {/* CONFIRM */}
      {step === 'confirm' && selectedSlot && (
        <div className="p-6">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">
            Подтверждение записи
          </h3>
          <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4 space-y-3 mb-6">
            <DetailRow label="Организация" value={org.name} />
            {selectedSpec && <DetailRow label="Специалист" value={selectedSpec.name} />}
            {selectedService && <DetailRow label="Услуга" value={selectedService.name} />}
            <DetailRow label="Дата" value={fmtDate(selectedSlot.date)} />
            <DetailRow
              label="Время"
              value={`${selectedSlot.startTime} — ${selectedSlot.endTime}`}
            />
            {selectedService?.price != null && (
              <DetailRow
                label="Стоимость"
                value={
                  selectedService.price === 0
                    ? 'Бесплатно'
                    : `${selectedService.price.toLocaleString()} ${selectedService.currency ?? 'KGS'}`
                }
                bold
              />
            )}
          </div>
          {bookError && (
            <p className="text-sm text-red-500 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">
              {bookError}
            </p>
          )}
        </div>
      )}
    </>
  )
}
