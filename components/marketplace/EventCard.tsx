'use client'

import { useState } from 'react'
import Image from 'next/image'
import { MapPin, Wifi, Users } from 'lucide-react'
import { getIdToken } from '@/lib/b2b/authClient'
import { API_URL, FORMAT_COLORS, PublicEvent } from '@/components/marketplace/marketplaceTypes'

export function EventCard({ event }: { event: PublicEvent }) {
  const [registered, setRegistered] = useState(false)
  const [saving, setSaving] = useState(false)

  const dateLabel = new Date(event.date).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    weekday: 'short',
  })
  const timeLabel = new Date(event.date).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const isFree = event.price === 0
  const spotsLow = event.spotsTotal > 0 && event.spotsLeft <= 5

  const handleRegister = async () => {
    if (registered || saving) return
    setSaving(true)
    try {
      const token = await getIdToken()
      const res = await fetch(`${API_URL}/marketplace/events/${event.id}/register`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok || res.status === 409) setRegistered(true)
    } catch {
      // silent
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col">
      <div className="h-40 bg-gradient-to-br from-violet-500 to-purple-700 relative overflow-hidden">
        {event.coverUrl && (
          <Image
            src={event.coverUrl}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover"
          />
        )}
        <div className="absolute inset-0 bg-black/30" />
        <span
          className={`absolute top-2 left-2 flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${FORMAT_COLORS[event.format] ?? FORMAT_COLORS.hybrid}`}
        >
          {event.format === 'online' ? (
            <Wifi className="w-3 h-3" />
          ) : (
            <MapPin className="w-3 h-3" />
          )}
          {event.format === 'online' ? 'Онлайн' : event.format === 'offline' ? 'Офлайн' : 'Гибрид'}
        </span>
        {isFree && (
          <span className="absolute top-2 right-2 bg-emerald-500 text-white text-xs font-bold px-2 py-1 rounded-full">
            Бесплатно
          </span>
        )}
        {spotsLow && !isFree && (
          <span className="absolute top-2 right-2 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded-full">
            Осталось {event.spotsLeft}!
          </span>
        )}
        <div className="absolute bottom-3 left-3 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm rounded-xl px-3 py-2">
          <div className="text-xs font-bold text-gray-900 dark:text-white">{dateLabel}</div>
          <div className="text-[11px] text-gray-500">{timeLabel}</div>
        </div>
      </div>

      <div className="p-4 flex flex-col flex-1">
        <p className="text-xs text-violet-600 dark:text-violet-400 font-semibold mb-1">
          {event.orgName}
        </p>
        <h3 className="font-bold text-gray-900 dark:text-white text-base leading-snug mb-3">
          {event.title}
        </h3>

        <div className="space-y-1.5 mb-4 text-sm text-gray-500 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-violet-500 flex-shrink-0" />
            <span className="truncate">
              {event.location}
              {event.city ? `, ${event.city}` : ''}
            </span>
          </div>
          {event.registeredCount > 0 && (
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-violet-500 flex-shrink-0" />
              <span>{event.registeredCount} участников</span>
            </div>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2">
          <span className="text-base font-bold text-gray-900 dark:text-white">
            {isFree ? (
              <span className="text-emerald-600">Бесплатно</span>
            ) : (
              `${event.price.toLocaleString('ru-RU')} ${event.currency}`
            )}
          </span>
          <button
            onClick={handleRegister}
            disabled={saving || registered}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              registered
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                : 'bg-violet-600 hover:bg-violet-700 text-white disabled:opacity-60'
            }`}
          >
            {registered ? '✓ Записан' : saving ? '...' : 'Зарегистрироваться'}
          </button>
        </div>
      </div>
    </div>
  )
}
