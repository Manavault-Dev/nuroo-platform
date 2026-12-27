'use client'

import { X, Clock, Calendar } from 'lucide-react'
import Link from 'next/link'
import { Step, formatDate } from '@/components/marketplace/org/orgPageModel'
import { Row, SuccessPanel } from '@/components/marketplace/org/OrgPageParts'
import type { OrgCtx } from './useOrgPage'

export function BookingSection({ ctx }: { ctx: OrgCtx }) {
  const {
    bookError,
    booking,
    dateOffset,
    dates,
    handleBook,
    handleSelectService,
    handleSelectSlot,
    locale,
    payment,
    selectedDate,
    selectedService,
    selectedSlot,
    selectedSpecialist,
    services,
    servicesLoading,
    setDateOffset,
    setSelectedDate,
    setSelectedSlot,
    setStep,
    slots,
    slotsLoading,
    step,
    t,
    user,
    visibleDates,
  } = ctx

  return (
    <>
      {/* Booking panel */}
      <div className="lg:col-span-3">
        {!selectedSpecialist ? (
          <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 p-8 text-center text-gray-400">
            <Calendar className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm">{t('selectService')}</p>
          </div>
        ) : step === 'success' ? (
          <SuccessPanel locale={locale} t={t} payment={payment} />
        ) : (
          <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden">
            {/* Steps breadcrumb */}
            <div className="flex border-b border-gray-100 dark:border-gray-800">
              {(['service', 'slot', 'confirm'] as Step[]).map((s, i) => {
                const stepLabels: Record<string, string> = {
                  service: t('services'),
                  slot: t('selectDate'),
                  confirm: t('confirmTitle'),
                }
                const isActive = step === s
                const isDone =
                  (s === 'service' && ['slot', 'confirm'].includes(step)) ||
                  (s === 'slot' && step === 'confirm')
                return (
                  <button
                    key={s}
                    onClick={() => {
                      if (isDone) setStep(s)
                    }}
                    disabled={!isDone && !isActive}
                    className={`flex-1 py-3 text-xs font-medium text-center transition-colors ${
                      isActive
                        ? 'text-primary-600 border-b-2 border-primary-500'
                        : isDone
                          ? 'text-gray-500 hover:text-primary-500 cursor-pointer'
                          : 'text-gray-300 cursor-not-allowed'
                    }`}
                  >
                    {i + 1}. {stepLabels[s]}
                  </button>
                )
              })}
            </div>

            <div className="p-5">
              {/* Step: Services */}
              {step === 'service' && (
                <div>
                  {servicesLoading ? (
                    <div className="flex justify-center py-8">
                      <div className="w-7 h-7 border-3 border-primary-400 border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : services.length === 0 ? (
                    <p className="text-gray-400 text-sm text-center py-6">{t('noServices')}</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {services.map((svc) => (
                        <button
                          key={svc.id}
                          onClick={() => handleSelectService(svc)}
                          className="flex items-center justify-between p-4 rounded-2xl border border-gray-200 dark:border-gray-700 hover:border-primary-400 bg-gray-50 dark:bg-gray-800 transition-all text-left"
                        >
                          <div>
                            <p className="font-medium text-gray-900 dark:text-white text-sm">
                              {svc.name}
                            </p>
                            {svc.description && (
                              <p className="text-gray-400 text-xs mt-0.5 line-clamp-1">
                                {svc.description}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1.5">
                              <span className="flex items-center gap-1 text-gray-400 text-xs">
                                <Clock className="w-3 h-3" />
                                {t('duration', { min: svc.durationMinutes })}
                              </span>
                              {svc.isOnline && (
                                <span className="text-emerald-600 text-xs">{t('online')}</span>
                              )}
                            </div>
                          </div>
                          <div className="text-right ml-4 flex-shrink-0">
                            <p className="font-semibold text-gray-900 dark:text-white text-sm">
                              {svc.price > 0
                                ? `${svc.price.toLocaleString()} ${svc.currency}`
                                : t('free')}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Step: Date + Slot */}
              {step === 'slot' && (
                <div>
                  {/* Date picker */}
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                    {t('selectDate')}
                  </p>
                  <div className="flex items-center gap-1 mb-4">
                    <button
                      onClick={() => setDateOffset(Math.max(0, dateOffset - 7))}
                      disabled={dateOffset === 0}
                      className="px-2 py-1.5 text-xs text-gray-500 hover:text-primary-600 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      {t('back7Days')}
                    </button>
                    <div className="flex-1 flex gap-1 overflow-x-auto pb-1">
                      {visibleDates.map((d) => (
                        <button
                          key={d}
                          onClick={() => {
                            setSelectedDate(d)
                            setSelectedSlot(null)
                          }}
                          className={`flex-shrink-0 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                            selectedDate === d
                              ? 'bg-primary-600 text-white'
                              : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-primary-100'
                          }`}
                        >
                          {formatDate(d, locale).split(',')[0]}
                          <br />
                          <span className="text-[10px] opacity-70">
                            {d.split('-').slice(1).join('/')}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => setDateOffset(Math.min(dates.length - 7, dateOffset + 7))}
                      disabled={dateOffset + 7 >= dates.length}
                      className="px-2 py-1.5 text-xs text-gray-500 hover:text-primary-600 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      {t('next7Days')}
                    </button>
                  </div>

                  {/* Slots */}
                  {selectedDate && (
                    <>
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        {t('selectTime')}
                      </p>
                      {slotsLoading ? (
                        <div className="flex justify-center py-4">
                          <div className="w-6 h-6 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" />
                        </div>
                      ) : slots.length === 0 ? (
                        <p className="text-gray-400 text-sm text-center py-4">{t('noSlots')}</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {slots.map((slot) => (
                            <button
                              key={slot.id}
                              onClick={() => handleSelectSlot(slot)}
                              className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                                selectedSlot?.id === slot.id
                                  ? 'bg-primary-600 text-white'
                                  : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-primary-100'
                              }`}
                            >
                              {slot.startTime}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Step: Confirm */}
              {step === 'confirm' && selectedSlot && (
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-4">
                    {t('confirmTitle')}
                  </h3>
                  <dl className="space-y-3 mb-6">
                    <Row
                      label={t('confirmSpecialist')}
                      value={selectedSpecialist?.fullName ?? ''}
                    />
                    {selectedService && (
                      <Row label={t('confirmService')} value={selectedService.name} />
                    )}
                    <Row label={t('confirmDate')} value={formatDate(selectedSlot.date, locale)} />
                    <Row
                      label={t('confirmTime')}
                      value={`${selectedSlot.startTime} – ${selectedSlot.endTime}`}
                    />
                  </dl>

                  {bookError && (
                    <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-2xl text-sm flex items-start gap-2">
                      <X className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      {bookError}
                    </div>
                  )}

                  {user ? (
                    <div className="flex gap-3">
                      <button
                        onClick={() => setStep('slot')}
                        className="flex-1 py-3 rounded-2xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 text-sm font-medium hover:bg-gray-50 transition-colors"
                      >
                        {t('cancelBtn')}
                      </button>
                      <button
                        onClick={handleBook}
                        disabled={booking}
                        className="flex-1 py-3 rounded-2xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                      >
                        {booking ? t('booking') : t('confirmBtn')}
                      </button>
                    </div>
                  ) : (
                    <div className="text-center">
                      <p className="text-gray-500 text-sm mb-3">{t('loginRequired')}</p>
                      <Link
                        href={`/${locale}/b2b/login`}
                        className="inline-block px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl shadow-md shadow-primary-600/20 text-sm font-semibold transition-colors"
                      >
                        {t('loginBtn')}
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
