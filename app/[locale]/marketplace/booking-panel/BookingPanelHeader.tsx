'use client'

import Image from 'next/image'
import Link from 'next/link'
import { X, Star, MapPin, Wifi, User, ExternalLink } from 'lucide-react'
import type { BookingPanelCtx } from './useBookingPanel'

export function BookingPanelHeader({ ctx }: { ctx: BookingPanelCtx }) {
  const { locale, onClose, org, setSelectedDate, setSelectedSlot, setStep } = ctx

  return (
    <>
      {/* ── Header ── */}
      <div className="flex-shrink-0 border-b border-gray-100 dark:border-gray-800">
        {/* Top row: logo + name + close */}
        <div className="flex items-center gap-3 px-4 pt-4 pb-3">
          {/* Logo */}
          <div className="relative w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-800 overflow-hidden flex-shrink-0 flex items-center justify-center border border-gray-200 dark:border-gray-700">
            {org.logoUrl ? (
              <Image
                src={org.logoUrl}
                alt=""
                fill
                sizes="48px"
                className="object-cover scale-[1.3]"
              />
            ) : (
              <User className="w-6 h-6 text-gray-400" />
            )}
          </div>

          {/* Name + meta */}
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-gray-900 dark:text-white text-sm leading-tight truncate">
              {org.name}
            </h2>
            <div className="flex items-center gap-2.5 mt-0.5 flex-wrap">
              {org.averageRating > 0 && (
                <span className="flex items-center gap-1 text-amber-500 text-xs font-semibold">
                  <Star className="w-3 h-3 fill-amber-400" />
                  {org.averageRating.toFixed(1)}
                  <span className="text-gray-400 font-normal">({org.reviewCount})</span>
                </span>
              )}
              {org.city && (
                <span className="flex items-center gap-1 text-gray-400 text-xs">
                  {org.isOnline ? <Wifi className="w-3 h-3" /> : <MapPin className="w-3 h-3" />}
                  {org.isOnline ? 'Онлайн' : org.city}
                </span>
              )}
            </div>
          </div>

          {/* Close */}
          <button
            onClick={onClose}
            aria-label="Закрыть"
            className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center justify-center text-gray-500 transition-colors flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-2 px-4 pb-4">
          <Link
            href={`/${locale}/marketplace/${org.id}`}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Подробнее
          </Link>
          <button
            onClick={() => {
              setStep('pick')
              setSelectedDate(null)
              setSelectedSlot(null)
            }}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-sm font-semibold text-white transition-colors"
          >
            Записаться
          </button>
        </div>
      </div>
    </>
  )
}
