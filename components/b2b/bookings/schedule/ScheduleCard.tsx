'use client'

import { CheckCircle2, Loader2 } from 'lucide-react'
import clsx from 'clsx'
import type { ScheduleCtx } from './useScheduleTab'

export function ScheduleCard({ ctx }: { ctx: ScheduleCtx }) {
  const {
    breakMins,
    days,
    handleSave,
    saved,
    saving,
    schedule,
    setBreakMins,
    setSlotDuration,
    slotDuration,
    t,
    toggleDay,
    updateWindow,
  } = ctx

  return (
    <>
      {/* ── CARD 1: Schedule ─────────────────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h3 className="text-sm font-bold text-gray-900">{t('workingHoursTitle')}</h3>
            <p className="text-xs text-gray-400 mt-0.5">Укажите дни и часы работы</p>
          </div>
          <div className="flex items-center gap-3">
            {saved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5" /> {t('saved')}
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white rounded-xl text-sm font-semibold hover:bg-primary-700 active:scale-95 disabled:opacity-60 transition-all"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {t('saveSchedule')}
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Slot settings */}
          <div className="flex gap-4 flex-wrap">
            <div>
              <label className="block text-xs text-gray-500 font-medium mb-1.5">
                {t('slotDurationLabel')}
              </label>
              <select
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-400 cursor-pointer"
                value={slotDuration}
                onChange={(e) => setSlotDuration(Number(e.target.value))}
              >
                {[15, 20, 30, 45, 60, 90, 120].map((v) => (
                  <option key={v} value={v}>
                    {t('minutesShort', { count: v })}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 font-medium mb-1.5">
                {t('breakBetweenSlotsLabel')}
              </label>
              <select
                className="border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-400 cursor-pointer"
                value={breakMins}
                onChange={(e) => setBreakMins(Number(e.target.value))}
              >
                {[0, 5, 10, 15, 20, 30].map((v) => (
                  <option key={v} value={v}>
                    {v === 0 ? t('noBreak') : t('minutesShort', { count: v })}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Day rows */}
          <div className="space-y-1.5">
            {days.map(({ key, label }) => {
              const cfg = schedule[key]
              return (
                <div
                  key={key}
                  className={clsx(
                    'flex items-center gap-3 px-4 py-3 rounded-xl transition-all',
                    cfg.enabled ? 'bg-primary-50' : 'bg-gray-50'
                  )}
                >
                  <button
                    onClick={() => toggleDay(key)}
                    aria-label={`Toggle ${label}`}
                    className={clsx(
                      'w-10 h-[22px] rounded-full relative transition-colors flex-shrink-0 focus:outline-none',
                      cfg.enabled ? 'bg-primary-500' : 'bg-gray-300'
                    )}
                  >
                    <span
                      className={clsx(
                        'absolute top-[3px] w-4 h-4 bg-white rounded-full shadow-sm transition-all duration-200',
                        cfg.enabled ? 'left-[22px]' : 'left-[3px]'
                      )}
                    />
                  </button>
                  <span
                    className={clsx(
                      'text-sm font-semibold w-8 flex-shrink-0',
                      cfg.enabled ? 'text-primary-700' : 'text-gray-400'
                    )}
                  >
                    {label}
                  </span>
                  {cfg.enabled ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={cfg.windows[0]?.start ?? '09:00'}
                        onChange={(e) => updateWindow(key, 0, 'start', e.target.value)}
                        className="w-[88px] border border-primary-200 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-primary-800 bg-white focus:outline-none focus:ring-2 focus:ring-primary-400 [&::-webkit-calendar-picker-indicator]:hidden tabular-nums"
                      />
                      <span className="text-gray-300 text-sm">—</span>
                      <input
                        type="time"
                        value={cfg.windows[0]?.end ?? '18:00'}
                        onChange={(e) => updateWindow(key, 0, 'end', e.target.value)}
                        className="w-[88px] border border-primary-200 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-primary-800 bg-white focus:outline-none focus:ring-2 focus:ring-primary-400 [&::-webkit-calendar-picker-indicator]:hidden tabular-nums"
                      />
                    </div>
                  ) : (
                    <span className="text-sm text-gray-400">{t('dayOff')}</span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}
