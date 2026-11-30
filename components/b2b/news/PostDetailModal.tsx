'use client'

import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

interface Props {
  /** the post, rendered as a card */
  children: ReactNode
  title: string
  closeLabel: string
  prevLabel: string
  nextLabel: string
  onClose: () => void
  /** null: there is no previous / next one */
  onPrev: (() => void) | null
  onNext: (() => void) | null
  /** "3 / 40" */
  position?: string
}

/**
 * A post opened from the gallery: the whole card over the page, with arrows to go to the
 * neighbouring posts. On a phone it fills the screen from the bottom.
 *
 * It sits below the photo viewer (z-110) and above the page, so a photo opened from
 * inside it opens on top.
 */
export function PostDetailModal({
  children,
  title,
  closeLabel,
  prevLabel,
  nextLabel,
  onClose,
  onPrev,
  onNext,
  position,
}: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      // Arrows move between posts, but not while someone is typing.
      const typing = (e.target as HTMLElement | null)?.closest('input, textarea, select')
      if (typing) return
      if (e.key === 'ArrowLeft' && onPrev) onPrev()
      if (e.key === 'ArrowRight' && onNext) onNext()
    }
    window.addEventListener('keydown', onKey)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden' // the page behind must not scroll
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose, onPrev, onNext])

  const arrow =
    'hidden lg:flex absolute top-1/2 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full bg-white text-gray-700 shadow-lg hover:bg-gray-50 disabled:opacity-0'

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[94dvh] w-full flex-col rounded-t-3xl bg-gray-50 shadow-2xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-2.5">
          <span className="flex items-center gap-1 text-xs font-medium text-gray-500 tabular-nums">
            <button
              type="button"
              onClick={() => onPrev?.()}
              disabled={!onPrev}
              aria-label={prevLabel}
              className="lg:hidden rounded-full p-1.5 hover:bg-gray-200 disabled:opacity-30"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            {position}
            <button
              type="button"
              onClick={() => onNext?.()}
              disabled={!onNext}
              aria-label={nextLabel}
              className="lg:hidden rounded-full p-1.5 hover:bg-gray-200 disabled:opacity-30"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="rounded-full p-2 text-gray-500 hover:bg-gray-200 hover:text-gray-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 sm:px-4">
          {children}
        </div>

        <button
          type="button"
          onClick={() => onPrev?.()}
          disabled={!onPrev}
          aria-label={prevLabel}
          className={`${arrow} -left-14`}
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={() => onNext?.()}
          disabled={!onNext}
          aria-label={nextLabel}
          className={`${arrow} -right-14`}
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>
    </div>,
    document.body
  )
}
