'use client'

import { Calendar, Clock, Loader2, Ban, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import { findBlockForSlot } from '@/components/b2b/bookings/bookingFormat'
import type { ScheduleCtx } from './useScheduleTab'

export function BlockingCalendarCard({ ctx }: { ctx: ScheduleCtx }) {
  const {
    CAL_DAYS,
    blockError,
    blockedCountOnDay,
    blocks,
    blocksLoading,
    calOffset,
    hasAnyBlock,
    isoDate,
    monthLabel,
    nextMonth,
    prevMonth,
    selectedDate,
    selectedDayLabel,
    selectedSlots,
    setSelectedDate,
    slotsForDate,
    t,
    today,
    toggleSlot,
    toggling,
    totalDays,
    viewMonth,
    viewYear,
    windowsForDate,
  } = ctx

  return (
    <>
      {/* ── CARD 2: Blocking calendar ─────────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h3 className="text-sm font-bold text-gray-900">{t('blockingTitle')}</h3>
          <p className="text-xs text-gray-400 mt-0.5">{t('blockingHint')}</p>
        </div>

        <div className="p-5">
          {blocksLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 text-primary-400 animate-spin" />
            </div>
          ) : (
            <div className="flex gap-8 flex-col sm:flex-row">
              {/* Calendar */}
              <div className="flex-shrink-0 w-full sm:w-60">
                <div className="flex items-center justify-between mb-3">
                  <button
                    onClick={prevMonth}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 transition-all"
                  >
                    <ChevronRight className="w-4 h-4 rotate-180" />
                  </button>
                  <p className="text-sm font-bold text-gray-800 capitalize">{monthLabel}</p>
                  <button
                    onClick={nextMonth}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 transition-all"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 mb-1">
                  {CAL_DAYS.map((d) => (
                    <div
                      key={d}
                      className="text-center text-[11px] font-semibold text-gray-300 py-1"
                    >
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-y-1">
                  {Array.from({ length: calOffset }).map((_, i) => (
                    <div key={`e${i}`} />
                  ))}
                  {Array.from({ length: totalDays }).map((_, i) => {
                    const day = i + 1
                    const date = isoDate(viewYear, viewMonth, day)
                    const isPast = date < today
                    const isSelected = date === selectedDate
                    const isToday = date === today
                    const isWorking = !!windowsForDate(date)
                    const daySlots = slotsForDate(date)
                    const hasBlocks = hasAnyBlock(date)
                    const allBlocked =
                      !!daySlots &&
                      daySlots.length > 0 &&
                      daySlots.every((s) => !!findBlockForSlot(date, s.start, s.end, blocks))

                    return (
                      <button
                        key={date}
                        disabled={isPast || !isWorking}
                        onClick={() => setSelectedDate(isSelected ? null : date)}
                        className={clsx(
                          'relative flex flex-col items-center justify-center rounded-xl h-9 text-sm font-semibold transition-all select-none focus:outline-none',
                          (isPast || !isWorking) && 'text-gray-200 cursor-not-allowed',
                          !isPast &&
                            isWorking &&
                            !isSelected &&
                            'cursor-pointer hover:bg-primary-50 hover:text-primary-700 text-gray-700',
                          isToday && !isSelected && 'ring-2 ring-primary-300',
                          isSelected && 'bg-primary-600 text-white shadow-sm scale-105'
                        )}
                      >
                        {day}
                        {!isSelected && hasBlocks && !allBlocked && (
                          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-amber-400" />
                        )}
                        {!isSelected && allBlocked && (
                          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-400" />
                        )}
                      </button>
                    )
                  })}
                </div>

                <div className="flex gap-4 mt-4 pt-3 border-t border-gray-100">
                  <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
                    <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" /> Частично
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
                    <span className="w-2 h-2 rounded-full bg-red-400 flex-shrink-0" /> Закрыт
                  </span>
                </div>
              </div>

              {/* Slot panel */}
              <div className="flex-1 min-w-0">
                {!selectedDate ? (
                  <div className="flex flex-col items-center justify-center h-full min-h-[180px] rounded-2xl border-2 border-dashed border-gray-100 text-center px-6">
                    <Calendar className="w-8 h-8 text-gray-200 mb-2" />
                    <p className="text-sm font-semibold text-gray-400">Выберите дату</p>
                    <p className="text-xs text-gray-300 mt-1">Нажмите на рабочий день</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-gray-900 capitalize">
                          {selectedDayLabel}
                        </p>
                        {selectedSlots !== null && (
                          <p className="text-xs text-gray-400 mt-0.5">
                            {t('slotsCount', { count: selectedSlots.length })}
                            {blockedCountOnDay > 0 && (
                              <span className="text-red-400 ml-1">
                                · {t('blockedCount', { count: blockedCountOnDay })}
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                      {selectedSlots !== null &&
                        selectedSlots.length > 0 &&
                        (blockedCountOnDay < selectedSlots.length ? (
                          <button
                            onClick={async () => {
                              for (const slot of selectedSlots) {
                                if (!findBlockForSlot(selectedDate, slot.start, slot.end, blocks))
                                  await toggleSlot(selectedDate, slot.start, slot.end)
                              }
                            }}
                            className="text-xs font-semibold text-red-500 hover:text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-all"
                          >
                            {t('closeAll')}
                          </button>
                        ) : (
                          <button
                            onClick={async () => {
                              for (const slot of selectedSlots) {
                                const ex = findBlockForSlot(
                                  selectedDate,
                                  slot.start,
                                  slot.end,
                                  blocks
                                )
                                if (ex) await toggleSlot(selectedDate, slot.start, slot.end)
                              }
                            }}
                            className="text-xs font-semibold text-primary-600 hover:text-primary-700 px-3 py-1.5 rounded-lg hover:bg-primary-50 transition-all"
                          >
                            {t('openAll')}
                          </button>
                        ))}
                    </div>

                    {selectedSlots === null ? (
                      <div className="flex items-center gap-2 px-4 py-3 bg-gray-50 rounded-xl text-sm text-gray-400">
                        <Ban className="w-4 h-4 text-gray-300 flex-shrink-0" />
                        {t('dayOff')}
                      </div>
                    ) : selectedSlots.length === 0 ? (
                      <p className="text-sm text-gray-400">{t('noSlots')}</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {selectedSlots.map((slot) => {
                          const slotKey = `${selectedDate}|${slot.start}`
                          const blocked = !!findBlockForSlot(
                            selectedDate,
                            slot.start,
                            slot.end,
                            blocks
                          )
                          const isToggling = toggling === slotKey
                          return (
                            <button
                              key={slotKey}
                              onClick={() => toggleSlot(selectedDate, slot.start, slot.end)}
                              disabled={isToggling}
                              className={clsx(
                                'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border transition-all',
                                blocked
                                  ? 'bg-red-50 border-red-200 text-red-500 hover:bg-red-100'
                                  : 'bg-white border-gray-200 text-gray-700 hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700',
                                isToggling && 'opacity-50 cursor-wait'
                              )}
                            >
                              {isToggling ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : blocked ? (
                                <Ban className="w-3.5 h-3.5" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-gray-300" />
                              )}
                              <span
                                className={clsx(
                                  'tabular-nums',
                                  blocked && 'line-through opacity-70'
                                )}
                              >
                                {slot.start}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {blockError && (
                      <p className="text-xs text-red-500 flex items-center gap-1.5">
                        <Ban className="w-3 h-3" /> {blockError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
