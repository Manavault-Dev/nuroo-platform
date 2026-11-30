'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react'
import { formatDuration } from '@/lib/b2b/orgPosts'
import { AuthImage } from './AuthImage'

export interface PhotoItem {
  key: string
  /** the small picture, for the grid */
  loadThumb: () => Promise<string>
  /** the big picture, for the viewer */
  loadFull: () => Promise<string>
  /** set for a video: the pictures above are its poster frame */
  video?: { duration: number | null }
}

interface Props {
  photos: PhotoItem[]
}

/** The photos of a post: a tidy grid, and a full-screen viewer on click. */
export function PostPhotos({ photos }: Props) {
  const t = useTranslations('b2b.pages.news')
  const [open, setOpen] = useState<number | null>(null)

  const close = useCallback(() => setOpen(null), [])
  const step = useCallback(
    (delta: number) =>
      setOpen((i) => (i === null ? i : (i + delta + photos.length) % photos.length)),
    [photos.length]
  )

  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close, step])

  if (photos.length === 0) return null

  const columns =
    photos.length === 1 ? 'grid-cols-1' : photos.length === 2 ? 'grid-cols-2' : 'grid-cols-3'

  return (
    <>
      <ul className={`mt-3 grid gap-1.5 ${columns}`}>
        {photos.map((photo, i) => (
          <li key={photo.key}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={t('viewPhoto', { number: i + 1, count: photos.length })}
              className="block w-full overflow-hidden rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <span className="relative block">
                <AuthImage
                  load={photo.loadThumb}
                  cacheKey={`${photo.key}:thumb`}
                  alt={t('photoAlt', { number: i + 1 })}
                  className={`w-full object-cover ${photos.length === 1 ? 'max-h-80' : 'aspect-square'}`}
                />
                {photo.video && (
                  <>
                    <span
                      className="absolute inset-0 flex items-center justify-center"
                      aria-hidden="true"
                    >
                      <span className="rounded-full bg-black/55 p-3 text-white">
                        <Play className="w-5 h-5 fill-current" />
                      </span>
                    </span>
                    {formatDuration(photo.video.duration) && (
                      <span className="absolute bottom-2 right-2 rounded bg-black/65 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums">
                        {formatDuration(photo.video.duration)}
                      </span>
                    )}
                  </>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {open !== null &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('viewPhoto', { number: open + 1, count: photos.length })}
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/90"
            onClick={close}
          >
            <button
              type="button"
              onClick={close}
              aria-label={t('closePhoto')}
              className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="w-5 h-5" />
            </button>

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    step(-1)
                  }}
                  aria-label={t('prevPhoto')}
                  className="absolute left-3 p-3 rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    step(1)
                  }}
                  aria-label={t('nextPhoto')}
                  className="absolute right-3 p-3 rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            <div className="max-w-[94vw] max-h-[88vh]" onClick={(e) => e.stopPropagation()}>
              <AuthImage
                load={photos[open].loadFull}
                cacheKey={`${photos[open].key}:full`}
                alt={t('photoAlt', { number: open + 1 })}
                className="max-w-[94vw] max-h-[88vh] min-w-[40vw] min-h-[40vh] object-contain rounded-lg"
              />
            </div>

            {photos[open].video && (
              <p className="absolute top-5 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-4 py-1.5 text-sm text-white/90">
                {t('videoStaffNote')}
              </p>
            )}

            <p className="absolute bottom-4 text-sm text-white/70 tabular-nums">
              {open + 1} / {photos.length}
            </p>
          </div>,
          document.body
        )}
    </>
  )
}
