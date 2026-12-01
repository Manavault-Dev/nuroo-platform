'use client'

import { clsx } from 'clsx'
import { X, type LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconBadge, type Tone } from '@/components/ui/soft'

/**
 * The one window of the product. On a phone it rises from the bottom as a sheet; on a computer
 * it sits in the middle. Every dialog is built from Modal + ModalHeader + ModalBody + ModalFooter,
 * so spacing, corners, the dimmed background and closing with Escape are the same everywhere.
 *
 * Layers (Tailwind needs the full class names): windows 110, alerts above them 120, toasts 130.
 */

const SIZES = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-xl',
  '2xl': 'sm:max-w-3xl',
} as const

export type ModalSize = keyof typeof SIZES

const PRINT_CSS = `@media print {
  body > *:not([data-print-root]) { display: none !important; }
  [data-print-root] { position: static !important; display: block !important; padding: 0 !important; }
  [data-print-root] [data-print-hide] { display: none !important; }
  [data-print-root] [data-print-sheet] { box-shadow: none !important; max-height: none !important; width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
}`

export function Modal({
  onClose,
  size = 'md',
  layer = 'z-[110]',
  labelledBy,
  printable = false,
  children,
}: {
  /** closes the window from the backdrop and Escape. Leave it out for a window that must be answered. */
  onClose?: () => void
  size?: ModalSize
  /** a window opened over another one passes a higher layer */
  layer?: string
  /** id of the element that names the window, for screen readers */
  labelledBy?: string
  /** when the page is printed, only this window is on the paper (a receipt) */
  printable?: boolean
  children: ReactNode
}) {
  useEffect(() => {
    if (!onClose) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      data-print-root={printable || undefined}
      className={clsx('fixed inset-0 flex items-end justify-center sm:items-center sm:p-4', layer)}
    >
      {printable && <style>{PRINT_CSS}</style>}
      <div
        data-print-hide={printable || undefined}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        data-print-sheet={printable || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={clsx(
          'relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl',
          SIZES[size]
        )}
      >
        {children}
      </div>
    </div>,
    document.body
  )
}

export function ModalHeader({
  title,
  titleId,
  subtitle,
  icon,
  tone = 'teal',
  onClose,
  closeLabel,
  disabled,
}: {
  title: string
  titleId?: string
  subtitle?: string
  icon?: LucideIcon
  tone?: Tone
  /** shows a close button */
  onClose?: () => void
  closeLabel?: string
  disabled?: boolean
}) {
  return (
    <div className="flex items-start gap-3.5 px-6 pb-3 pt-6 sm:px-7">
      {icon && <IconBadge icon={icon} tone={tone} />}
      <div className="min-w-0 flex-1">
        <h2 id={titleId} className="text-lg font-bold leading-snug text-gray-900">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          disabled={disabled}
          aria-label={closeLabel}
          data-print-hide
          className="shrink-0 rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

/**
 * The scrolling middle. Under a ModalHeader the default padding is right; a window that writes
 * its own heading inside passes `pad="full"` to get the same room on all four sides.
 * `flush` removes the padding for content that brings its own.
 */
export function ModalBody({
  children,
  pad = 'body',
  flush = false,
}: {
  children: ReactNode
  pad?: 'body' | 'full'
  flush?: boolean
}) {
  return (
    <div
      className={clsx(
        'min-h-0 flex-1 overflow-y-auto',
        !flush && pad === 'body' && 'px-6 pb-5 pt-1 sm:px-7',
        !flush && pad === 'full' && 'p-6 sm:p-7'
      )}
    >
      {children}
    </div>
  )
}

/** The row of buttons at the bottom; it stays in view while the middle scrolls. */
export function ModalFooter({ children }: { children: ReactNode }) {
  return (
    <div data-print-hide className="flex shrink-0 gap-3 border-t border-gray-100 px-6 py-4 sm:px-7">
      {children}
    </div>
  )
}
