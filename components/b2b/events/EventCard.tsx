'use client'

import NextImage from 'next/image'
import { MapPin, Users, Pencil, Trash2, Loader2, Wifi, Info } from 'lucide-react'
import { OrgEvent } from '@/components/b2b/events/eventsModel'
import { hasEventEnded } from '@/lib/b2b/eventVisibility'

export function EventCard({
  event: ev,
  isAdmin,
  deleting,
  onEdit,
  onDelete,
  onTogglePublish,
  onViewRegistrations,
}: {
  event: OrgEvent
  isAdmin: boolean
  deleting: boolean
  onEdit: () => void
  onDelete: () => void
  onTogglePublish: () => void
  onViewRegistrations: () => void
}) {
  const start = new Date(ev.date)
  const dateLabel = start.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    // A year is only worth showing when it is not the current one.
    ...(start.getFullYear() !== new Date().getFullYear() && { year: 'numeric' as const }),
    hour: '2-digit',
    minute: '2-digit',
  })
  // Published, but already over: parents no longer see it.
  const hiddenBecausePast = ev.status === 'published' && hasEventEnded(ev.date, ev.endDate)

  const statusColors = {
    published: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
    draft: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    cancelled: 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400',
  }

  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden flex flex-col shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
      <div className="h-36 bg-gradient-to-br from-violet-500 to-purple-700 relative overflow-hidden">
        {ev.coverUrl && (
          <NextImage
            src={ev.coverUrl}
            alt=""
            fill
            className="object-cover"
            sizes="(max-width: 640px) 100vw, 33vw"
          />
        )}
        <div className="absolute inset-0 bg-black/25" />
        <span
          className={`absolute top-3 right-3 text-xs font-bold px-3 py-1.5 rounded-full shadow-sm ${statusColors[ev.status]}`}
        >
          {ev.status === 'published'
            ? 'Опубликовано'
            : ev.status === 'draft'
              ? 'Черновик'
              : 'Отменено'}
        </span>
        <div className="absolute bottom-3 left-3 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm rounded-xl px-3 py-1.5">
          <div className="text-[11px] font-bold text-gray-900 dark:text-white">{dateLabel}</div>
        </div>
      </div>

      <div className="p-4 flex flex-col flex-1">
        <h3 className="font-bold text-gray-900 dark:text-white text-sm leading-snug mb-2 line-clamp-2">
          {ev.title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 mb-1">
          {ev.format === 'online' ? <Wifi className="w-3 h-3" /> : <MapPin className="w-3 h-3" />}
          <span className="truncate">{ev.location}</span>
        </div>
        {hiddenBecausePast && (
          <p className="mb-3 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium leading-snug text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Мероприятие закончилось — в приложении и на сайте не показывается
          </p>
        )}
        <button
          onClick={onViewRegistrations}
          className="flex items-center gap-1.5 text-xs text-primary-600 dark:text-primary-400 font-semibold mb-4 hover:underline"
        >
          <Users className="w-3 h-3" />
          <span>{ev.registeredCount} зарегистрировались</span>
          {ev.spotsTotal > 0 && (
            <span className="text-gray-400 font-normal">/ {ev.spotsTotal}</span>
          )}
        </button>

        {isAdmin && (
          <div className="mt-auto flex items-center gap-2">
            <button
              onClick={onTogglePublish}
              className={`flex-1 min-h-[40px] rounded-2xl text-xs font-semibold transition-colors ${
                ev.status === 'published'
                  ? 'bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {ev.status === 'published' ? 'Снять с публикации' : 'Опубликовать'}
            </button>
            <button
              onClick={onEdit}
              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition-colors"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              onClick={onDelete}
              disabled={deleting}
              className="p-2 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:hover:bg-red-900/40 text-red-500 transition-colors disabled:opacity-60"
            >
              {deleting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
