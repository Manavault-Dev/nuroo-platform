'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { apiClient } from '@/lib/b2b/api'
import { Calendar, Clock, Loader2, Ban, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import { BlockedPeriod, WeekSchedule } from '@/components/b2b/bookings/bookingTypes'
import {
  dayKeyFromIso,
  findBlockForSlot,
  generateDaySlots,
} from '@/components/b2b/bookings/bookingFormat'

// ── Blocking section ──────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function BlockingSection({
  orgId,
  specialistId,
  schedule,
  slotDuration,
  breakMins,
}: {
  orgId: string
  specialistId: string
  schedule: WeekSchedule
  slotDuration: number
  breakMins: number
}) {
  const t = useTranslations('b2b.pages.bookings')
  const [blocks, setBlocks] = useState<BlockedPeriod[]>([])
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState<string | null>(null) // slotKey being saved
  const [error, setError] = useState('')

  // Calendar state
  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const today = now.toISOString().split('T')[0]

  // ── Data loading ─────────────────────────────────────────────────────────────

  useEffect(() => {
    apiClient
      .getSpecialistBlocking(orgId, specialistId)
      .then((r) => setBlocks(r.blocks))
      .catch(() => setBlocks([]))
      .finally(() => setLoading(false))
  }, [orgId, specialistId])

  // ── Calendar helpers ─────────────────────────────────────────────────────────

  const isoDate = (y: number, m: number, d: number) =>
    `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

  const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
  const firstWeekday = (y: number, m: number) => {
    const d = new Date(y, m, 1).getDay()
    return d === 0 ? 6 : d - 1 // Mon = 0
  }

  const prevMonth = () =>
    viewMonth === 0 ? (setViewYear((y) => y - 1), setViewMonth(11)) : setViewMonth((m) => m - 1)
  const nextMonth = () =>
    viewMonth === 11 ? (setViewYear((y) => y + 1), setViewMonth(0)) : setViewMonth((m) => m + 1)

  const monthLabel = new Intl.DateTimeFormat('ru', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(viewYear, viewMonth, 1))

  // Does this date have ANY block (partial or full-day)?
  const hasAnyBlock = (date: string) => blocks.some((b) => date >= b.startDate && date <= b.endDate)

  // Count blocked slots on a date
  const blockedSlotsOnDate = (date: string) =>
    blocks.filter((b) => date >= b.startDate && date <= b.endDate)

  // ── Slot helpers ─────────────────────────────────────────────────────────────

  // Get the working windows for a given date based on weekly schedule
  const windowsForDate = (date: string) => {
    const key = dayKeyFromIso(date)
    const dayCfg = schedule[key]
    if (!dayCfg?.enabled) return null
    return dayCfg.windows
  }

  // All slots for the selected date
  const slotsForDate = (date: string) => {
    const windows = windowsForDate(date)
    if (!windows) return null
    return generateDaySlots(windows, slotDuration, breakMins)
  }

  // ── Toggle a single slot ─────────────────────────────────────────────────────

  const toggleSlot = async (date: string, start: string, end: string) => {
    const slotKey = `${date}|${start}`
    const existing = findBlockForSlot(date, start, end, blocks)

    setToggling(slotKey)
    setError('')
    try {
      if (existing) {
        // Unblock
        await apiClient.deleteSpecialistBlock(orgId, specialistId, existing.id)
        setBlocks((prev) => prev.filter((b) => b.id !== existing.id))
      } else {
        // Block this slot
        const res = await apiClient.createSpecialistBlock(orgId, specialistId, {
          startDate: date,
          endDate: date,
          startTime: start,
          endTime: end,
          reason: null,
        })
        setBlocks((prev) => [
          ...prev,
          {
            id: res.block.id,
            startDate: date,
            endDate: date,
            startTime: start,
            endTime: end,
            reason: null,
          },
        ])
      }
    } catch {
      setError(existing ? t('blockDeleteError') : t('blockSaveError'))
    } finally {
      setToggling(null)
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  const DAY_NAMES = [
    t('days.mon'),
    t('days.tue'),
    t('days.wed'),
    t('days.thu'),
    t('days.fri'),
    t('days.sat'),
    t('days.sun'),
  ]
  const totalDays = daysInMonth(viewYear, viewMonth)
  const offset = firstWeekday(viewYear, viewMonth)

  const selectedSlots = selectedDate ? slotsForDate(selectedDate) : null
  const selectedDayLabel = selectedDate
    ? new Intl.DateTimeFormat('ru', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(selectedDate + 'T00:00:00Z'))
    : null

  return (
    <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
      {/* Section header */}
      <div className="px-5 pt-5 pb-4 border-b border-gray-100">
        <p className="text-sm font-bold text-gray-800">{t('blockingTitle')}</p>
        <p className="text-xs text-gray-400 mt-0.5">{t('blockingHint')}</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="w-5 h-5 text-gray-300 animate-spin" />
        </div>
      ) : (
        <div className="md:flex">
          {/* ── Left: mini calendar ── */}
          <div className="p-5 md:w-72 md:border-r md:border-gray-100 flex-shrink-0">
            {/* Month nav */}
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={prevMonth}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"
              >
                <ChevronRight className="w-4 h-4 rotate-180" />
              </button>
              <p className="text-sm font-bold text-gray-800 capitalize">{monthLabel}</p>
              <button
                onClick={nextMonth}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Day names */}
            <div className="grid grid-cols-7 mb-1">
              {DAY_NAMES.map((d) => (
                <div key={d} className="text-center text-xs font-semibold text-gray-300 py-1">
                  {d}
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7 gap-y-1">
              {Array.from({ length: offset }).map((_, i) => (
                <div key={`e${i}`} />
              ))}
              {Array.from({ length: totalDays }).map((_, i) => {
                const day = i + 1
                const date = isoDate(viewYear, viewMonth, day)
                const isPast = date < today
                const isSelected = date === selectedDate
                const isToday = date === today
                const hasBlocks = hasAnyBlock(date)
                const isWorking = !!windowsForDate(date)

                return (
                  <button
                    key={date}
                    disabled={isPast}
                    onClick={() => setSelectedDate(isSelected ? null : date)}
                    className={clsx(
                      'relative flex flex-col items-center justify-center rounded-xl h-9 text-sm font-semibold transition-all select-none',
                      isPast && 'text-gray-200 cursor-not-allowed',
                      !isPast &&
                        !isSelected &&
                        isWorking &&
                        'text-gray-700 hover:bg-gray-50 cursor-pointer',
                      !isPast &&
                        !isSelected &&
                        !isWorking &&
                        'text-gray-300 cursor-pointer hover:bg-gray-50',
                      isToday && !isSelected && 'ring-1 ring-inset ring-primary-300',
                      isSelected && 'bg-primary-600 text-white shadow-sm'
                    )}
                  >
                    {day}
                    {/* Dot: has blocked slots */}
                    {hasBlocks && !isSelected && (
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-400" />
                    )}
                    {/* Dot: non-working */}
                    {!isWorking && !isPast && !isSelected && !hasBlocks && (
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-gray-200" />
                    )}
                  </button>
                )
              })}
            </div>

            {/* Legend */}
            <div className="flex gap-3 mt-4 flex-wrap">
              <span className="flex items-center gap-1.5 text-xs text-gray-400">
                <span className="w-2 h-2 rounded-full bg-red-400 inline-block" />
                Есть блокировки
              </span>
              <span className="flex items-center gap-1.5 text-xs text-gray-400">
                <span className="w-2 h-2 rounded-full bg-gray-200 inline-block" />
                Нерабочий день
              </span>
            </div>
          </div>

          {/* ── Right: slot grid for selected day ── */}
          <div className="flex-1 p-5">
            {!selectedDate ? (
              <div className="flex flex-col items-center justify-center h-full min-h-[180px] text-center">
                <Calendar className="w-8 h-8 text-gray-200 mb-3" />
                <p className="text-sm font-semibold text-gray-400">{t('selectDateHint')}</p>
                <p className="text-xs text-gray-300 mt-1">{t('selectDateSubhint')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Day label */}
                <p className="text-sm font-bold text-gray-800 capitalize">{selectedDayLabel}</p>

                {selectedSlots === null ? (
                  // Non-working day
                  <div className="flex items-center gap-2 text-gray-400 text-sm">
                    <Ban className="w-4 h-4 text-gray-300" />
                    {t('nonWorkingDay')}
                  </div>
                ) : selectedSlots.length === 0 ? (
                  // No slots (schedule window too short for slot duration)
                  <div className="text-sm text-gray-400">{t('noSlotsAvailable')}</div>
                ) : (
                  <>
                    <p className="text-xs text-gray-400">{t('slotToggleHint')}</p>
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
                              'flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border transition-all',
                              blocked
                                ? 'bg-red-50 border-red-200 text-red-500 hover:bg-red-100'
                                : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100',
                              isToggling && 'opacity-50 cursor-not-allowed'
                            )}
                          >
                            {isToggling ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : blocked ? (
                              <Ban className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3 text-gray-400" />
                            )}
                            <span className={blocked ? 'line-through' : ''}>{slot.start}</span>
                          </button>
                        )
                      })}
                    </div>

                    {/* Summary for selected day */}
                    {blockedSlotsOnDate(selectedDate).length > 0 && (
                      <p className="text-xs text-red-400 font-medium pt-1">
                        {t('slotsBlocked', {
                          blocked: blockedSlotsOnDate(selectedDate).length,
                          total: selectedSlots.length,
                        })}
                      </p>
                    )}
                  </>
                )}

                {error && <p className="text-sm text-red-500">{error}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
