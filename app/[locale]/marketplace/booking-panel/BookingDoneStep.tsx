'use client'

import { CheckCircle } from 'lucide-react'
import type { BookingPanelCtx } from './useBookingPanel'
import { DetailRow } from './bookingPanelHelpers'

export function BookingDoneStep({ ctx }: { ctx: BookingPanelCtx }) {
  const {
    bookedSlot,
    fmtDate,
    org,
    payment,
    selectedService,
    selectedSpec,
    setBookedSlot,
    setSelectedDate,
    setSelectedSlot,
    setStep,
    step,
  } = ctx

  return (
    <>
      {/* DONE */}
      {step === 'done' && bookedSlot && (
        <div className="p-6">
          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-primary-50 dark:bg-primary-900/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-primary-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-1">
              Запись подтверждена
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {fmtDate(bookedSlot.date)} в {bookedSlot.startTime}
            </p>
          </div>
          {payment && /^https?:\/\//.test(payment.paymentUrl) && (
            <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                Осталось оплатить
              </p>
              <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
                Время закреплено за вами до{' '}
                {new Date(payment.dueAt).toLocaleString('ru-RU', {
                  day: 'numeric',
                  month: 'long',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                . Если оплата не поступит, запись отменится.
              </p>
              <a
                href={payment.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
              >
                Оплатить {payment.amount} {payment.currency}
              </a>
            </div>
          )}
          <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4 space-y-3 mb-6">
            <DetailRow label="Организация" value={org.name} />
            {selectedSpec && <DetailRow label="Специалист" value={selectedSpec.name} />}
            {selectedService && <DetailRow label="Услуга" value={selectedService.name} />}
            <DetailRow label="Дата" value={fmtDate(bookedSlot.date)} />
            <DetailRow label="Время" value={`${bookedSlot.startTime} — ${bookedSlot.endTime}`} />
          </div>
          <div className="space-y-2">
            <button className="w-full py-3 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold transition-colors">
              Добавить в календарь
            </button>
            <button
              onClick={() => {
                setStep('pick')
                setSelectedDate(null)
                setSelectedSlot(null)
                setBookedSlot(null)
              }}
              className="w-full py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
            >
              Записаться ещё раз
            </button>
          </div>
        </div>
      )}
    </>
  )
}
