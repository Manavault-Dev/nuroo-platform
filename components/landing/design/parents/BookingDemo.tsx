'use client'

import { Check } from 'lucide-react'
import { clsx } from 'clsx'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { BookingScreen, PhoneGradients } from '../phoneParts'

const TIMES = ['10:00', '11:30', '16:00', '17:30']

const slot = (chosen: boolean) =>
  clsx(
    'min-h-[36px] rounded-[10px] border text-xs font-semibold transition-colors duration-200',
    chosen ? 'border-[#35695b] bg-[#35695b] text-white' : 'border-[#d9d9d3] bg-white'
  )

/** An example booking to try: the day and the time are chosen, nothing is sent anywhere. */
export function BookingDemo() {
  const t = useTranslations('landing.design.family.booking')
  const days = t('days').split('|')
  const [day, setDay] = useState(1)
  const [time, setTime] = useState(TIMES[1])
  const [booked, setBooked] = useState(false)
  const chosen = { day: days[day], time }

  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-[#e9ebe8] p-4 sm:flex sm:aspect-[563/551] sm:items-center sm:p-6">
      <svg
        viewBox="-1 -1 241 501"
        className="absolute left-[48%] top-[8%] hidden w-[48%] sm:block"
        aria-hidden="true"
      >
        <defs>
          <PhoneGradients ids="two-clicks" />
        </defs>
        <BookingScreen ids="two-clicks" height={499} />
      </svg>

      <div
        role="group"
        aria-label={t('alt')}
        className="relative w-full rounded-[1.25rem] bg-white p-5 shadow-[0_18px_40px_-18px_rgba(15,22,20,0.3)] sm:max-w-[373px]"
      >
        <div className="flex items-start gap-3">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#dfeae6] text-[11px] font-bold text-[#35695b]"
            aria-hidden="true"
          >
            {t('initials')}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold">{t('name')}</p>
            <p className="text-xs text-[#6b736f]">{t('role')}</p>
          </div>
          <div className="text-right">
            <p className="text-[15px] font-bold">{t('price')}</p>
            <p className="text-xs text-[#6b736f]">{t('length')}</p>
          </div>
        </div>

        <p className="mt-4 text-xs text-[#6b736f]">{t('month')}</p>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {days.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={day === i}
              onClick={() => {
                setDay(i)
                setBooked(false)
              }}
              className={slot(day === i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {TIMES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={time === value}
              onClick={() => {
                setTime(value)
                setBooked(false)
              }}
              className={slot(time === value)}
            >
              {value}
            </button>
          ))}
        </div>

        <div className="mt-4 min-h-[66px]" aria-live="polite">
          {booked ? (
            <div className="nm-swap flex items-center gap-3 rounded-2xl bg-[#e4efeb] p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#35695b] text-white">
                <Check className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="text-sm">
                <span className="block font-bold">{t('booked')}</span>
                <span className="text-[#4b524f]">{t('bookedText', chosen)}</span>
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setBooked(true)}
              className="nm-btn min-h-[44px] w-full rounded-full bg-[#8ec7b6] px-4 text-sm font-bold"
            >
              {t('button', chosen)}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
