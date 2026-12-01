'use client'

import Image from 'next/image'
import { useState } from 'react'
import { CheckCircle } from 'lucide-react'

// ─── Booking Flow Mockup ───────────────────────────────────────────────────
export const DATES = ['Пн 18', 'Вт 19', 'Ср 20', 'Чт 21', 'Пт 22']

export const SLOTS = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00']

export function BookingFlowMockup() {
  const [selectedDate, setSelectedDate] = useState(1)
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null)
  const [confirmed, setConfirmed] = useState(false)

  if (confirmed) {
    return (
      <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xl p-6 flex flex-col items-center text-center booking-success-enter">
        <div className="w-14 h-14 rounded-full bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center mb-4">
          <CheckCircle className="w-7 h-7 text-teal-600" />
        </div>
        <div className="text-base font-bold text-gray-900 dark:text-white mb-1">
          Запись подтверждена
        </div>
        <div className="flex items-center gap-3 my-3">
          <div className="w-10 h-10 rounded-full overflow-hidden relative flex-shrink-0 border border-gray-100">
            <Image
              src="/specialist-profile.png"
              alt="Айзада М."
              fill
              className="object-cover"
              sizes="40px"
            />
          </div>
          <div className="text-sm text-left text-gray-500 dark:text-gray-400">
            Айзада М. · Логопед
            <br />
            {DATES[selectedDate]} · {SLOTS[selectedSlot!]}
          </div>
        </div>
        <div className="w-full p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 text-left mb-4">
          <div className="flex items-center gap-2">
            <span className="text-lg">📅</span>
            <div>
              <div className="text-xs font-semibold text-gray-800 dark:text-white">
                Google Meet создан
              </div>
              <div className="text-[10px] text-teal-600">meet.google.com/abc-nuroo-xyz</div>
            </div>
          </div>
        </div>
        <button
          onClick={() => {
            setConfirmed(false)
            setSelectedSlot(null)
          }}
          className="text-xs text-gray-400 hover:text-teal-600 transition-colors"
        >
          ← Назад
        </button>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-xl overflow-hidden">
      {/* Header with real photo */}
      <div className="px-4 pt-4 pb-3 flex items-center gap-3 border-b border-gray-100 dark:border-gray-800">
        <div className="w-10 h-10 rounded-xl overflow-hidden relative flex-shrink-0">
          <Image
            src="/specialist-profile.png"
            alt="Айзада М."
            fill
            className="object-cover"
            sizes="40px"
          />
        </div>
        <div>
          <div className="text-xs font-bold text-gray-900 dark:text-white">Айзада М. · Логопед</div>
          <div className="text-[10px] text-gray-400">Консультация · 50 мин · 1 800 сом</div>
        </div>
      </div>

      <div className="px-4 py-3">
        {/* Date picker */}
        <div className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
          Выберите дату
        </div>
        <div className="grid grid-cols-5 gap-1.5 mb-4">
          {DATES.map((d, i) => (
            <button
              key={d}
              onClick={() => {
                setSelectedDate(i)
                setSelectedSlot(null)
              }}
              className={`py-2 rounded-xl text-center transition-all ${
                selectedDate === i
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:border-teal-300'
              }`}
            >
              <div className="text-[8px] font-medium">{d.split(' ')[0]}</div>
              <div className="text-[11px] font-bold">{d.split(' ')[1]}</div>
            </button>
          ))}
        </div>

        {/* Time slots */}
        <div className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
          Доступное время
        </div>
        <div className="grid grid-cols-3 gap-1.5 mb-4">
          {SLOTS.map((s, i) => {
            const unavail = i === 2 || i === 4
            return (
              <button
                key={s}
                disabled={unavail}
                onClick={() => !unavail && setSelectedSlot(i)}
                className={`py-2 rounded-xl text-xs font-medium border transition-all ${
                  unavail
                    ? 'border-gray-100 dark:border-gray-800 text-gray-300 dark:text-gray-600 line-through cursor-default'
                    : selectedSlot === i
                      ? 'bg-teal-600 border-teal-600 text-white shadow-sm'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-teal-400 bg-white dark:bg-gray-800'
                }`}
              >
                {s}
              </button>
            )
          })}
        </div>

        <button
          onClick={() => selectedSlot !== null && setConfirmed(true)}
          disabled={selectedSlot === null}
          className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-all ${
            selectedSlot !== null
              ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-default'
          }`}
        >
          {selectedSlot !== null ? `Записаться на ${SLOTS[selectedSlot]}` : 'Выберите время'}
        </button>
      </div>
    </div>
  )
}
