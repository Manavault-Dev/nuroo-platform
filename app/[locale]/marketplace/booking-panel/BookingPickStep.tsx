'use client'

import Image from 'next/image'
import { ChevronLeft, ChevronRight, Clock, User } from 'lucide-react'
import type { BookingPanelCtx } from './useBookingPanel'
import { WD, MO } from './bookingPanelHelpers'

export function BookingPickStep({ ctx }: { ctx: BookingPanelCtx }) {
  const {
    calDays,
    ds,
    isPast,
    month,
    nextMo,
    prevMo,
    readiness,
    selectedDate,
    selectedService,
    selectedSlot,
    selectedSpec,
    services,
    setSelectedDate,
    setSelectedService,
    setSelectedSlot,
    setSelectedSpec,
    slotsForDay,
    slotsLoading,
    specialists,
    step,
    todayStr,
    year,
  } = ctx

  return (
    <>
      {/* PICK — specialist + service + calendar + slots */}
      {step === 'pick' && readiness && !readiness.isBookable && (
        <div className="p-6 text-center">
          <p className="text-sm font-semibold text-amber-700 dark:text-amber-400 mb-1">
            Онлайн-запись пока недоступна
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {!readiness.hasSpecialist
              ? 'Организация ещё не добавила специалистов — свяжитесь по телефону или WhatsApp.'
              : !readiness.hasService
                ? 'Специалисты ещё не настроили услуги — свяжитесь по телефону или WhatsApp.'
                : 'Нет свободного времени в ближайшие 30 дней — свяжитесь по телефону или WhatsApp.'}
          </p>
        </div>
      )}
      {step === 'pick' && (!readiness || readiness.isBookable) && (
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {/* Specialist */}
          {specialists.length > 1 && (
            <div className="p-5">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Специалист
              </p>
              <div className="space-y-2">
                {specialists.map((sp) => (
                  <button
                    key={sp.id}
                    onClick={() => {
                      setSelectedSpec(sp)
                      setSelectedDate(null)
                      setSelectedSlot(null)
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${
                      selectedSpec?.id === sp.id
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                        : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                    }`}
                  >
                    <div className="relative w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden flex items-center justify-center flex-shrink-0">
                      {sp.avatarUrl ? (
                        <Image
                          src={sp.avatarUrl}
                          alt=""
                          fill
                          sizes="32px"
                          className="object-cover"
                        />
                      ) : (
                        <User className="w-4 h-4 text-gray-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${selectedSpec?.id === sp.id ? 'text-primary-700 dark:text-primary-300' : 'text-gray-900 dark:text-white'}`}
                      >
                        {sp.name}
                      </p>
                      {sp.role && <p className="text-xs text-gray-400 truncate">{sp.role}</p>}
                    </div>
                    {selectedSpec?.id === sp.id && (
                      <div className="w-2 h-2 rounded-full bg-primary-600 ml-auto flex-shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Service */}
          {services.length > 0 && (
            <div className="p-5">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Услуга
              </p>
              <div className="space-y-2">
                {services.map((svc) => (
                  <button
                    key={svc.id}
                    onClick={() => setSelectedService(svc)}
                    className={`w-full flex items-center justify-between px-4 py-3.5 rounded-xl border text-left transition-all ${
                      selectedService?.id === svc.id
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                        : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${selectedService?.id === svc.id ? 'text-primary-700 dark:text-primary-300' : 'text-gray-900 dark:text-white'}`}
                      >
                        {svc.name}
                      </p>
                      {svc.isOnline && <p className="text-xs text-emerald-600 mt-0.5">Онлайн</p>}
                      {svc.duration && (
                        <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {svc.duration} мин
                        </p>
                      )}
                    </div>
                    {svc.price != null && (
                      <span
                        className={`text-sm font-semibold ml-4 flex-shrink-0 ${selectedService?.id === svc.id ? 'text-primary-600' : 'text-gray-700 dark:text-gray-300'}`}
                      >
                        {svc.price === 0
                          ? 'Бесплатно'
                          : `${svc.price.toLocaleString()} ${svc.currency ?? 'KGS'}`}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Calendar */}
          <div className="p-5">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-4">
              Выберите дату
            </p>
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={prevMo}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              >
                <ChevronLeft className="w-4 h-4 text-gray-500" />
              </button>
              <span className="text-sm font-semibold text-gray-900 dark:text-white">
                {MO[month]} {year}
              </span>
              <button
                onClick={nextMo}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              >
                <ChevronRight className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            <div className="grid grid-cols-7 mb-2">
              {WD.map((d) => (
                <div key={d} className="text-center text-xs font-medium text-gray-400 py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-y-1">
              {calDays.map((day, i) => {
                if (!day) return <div key={i} />
                const d = ds(day)
                const past = isPast(day)
                const isTd = d === todayStr
                const sel = selectedDate === d
                return (
                  <button
                    key={i}
                    disabled={past}
                    onClick={() => {
                      setSelectedDate(d)
                      setSelectedSlot(null)
                    }}
                    className={`aspect-square text-sm font-medium rounded-xl transition-all ${
                      past
                        ? 'text-gray-300 dark:text-gray-700 cursor-not-allowed'
                        : sel
                          ? 'bg-primary-600 text-white font-semibold shadow-sm'
                          : isTd
                            ? 'text-primary-700 dark:text-primary-300 ring-1 ring-primary-400 font-semibold'
                            : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                  >
                    {day}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Slots */}
          {selectedDate && (
            <div className="p-5">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                Доступное время
              </p>
              {slotsLoading ? (
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className="h-10 w-20 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse"
                    />
                  ))}
                </div>
              ) : slotsForDay.length === 0 ? (
                <p className="text-sm text-gray-400 py-2">
                  Нет свободных слотов — выберите другой день
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {slotsForDay.map((sl) => (
                    <button
                      key={sl.id}
                      onClick={() => setSelectedSlot(sl)}
                      className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                        selectedSlot?.id === sl.id
                          ? 'bg-primary-600 border-primary-600 text-white'
                          : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-primary-400 hover:text-primary-700'
                      }`}
                    >
                      {sl.startTime}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  )
}
