'use client'

import { clsx } from 'clsx'
import { X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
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
  [data-print-root] { position: static !important; display: block !important; padding: 0 !important; height: auto !important; }
  [data-print-root] [data-print-frame] { position: static !important; display: block !important; padding: 0 !important; height: auto !important; }
  [data-print-root] [data-print-hide] { display: none !important; }
  [data-print-root] [data-print-sheet] { box-shadow: none !important; max-height: none !important; width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
}`

/**
 * The page under an open window stays still: no scrolling behind the dimmed background, and
 * the end of the window's own scroll does not carry on into the page. Counted, so a window
 * over a window unlocks only when the last one closes. The scrollbar's room is kept, so the
 * page does not shift sideways on a computer.
 */
let pageLocks = 0
let pageBefore: { overflow: string; paddingRight: string } | null = null

function lockPage() {
  if (pageLocks++ > 0) return
  const html = document.documentElement
  const scrollbar = window.innerWidth - html.clientWidth
  pageBefore = { overflow: html.style.overflow, paddingRight: document.body.style.paddingRight }
  html.style.overflow = 'hidden'
  if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`
}

function unlockPage() {
  if (--pageLocks > 0 || !pageBefore) return
  document.documentElement.style.overflow = pageBefore.overflow
  document.body.style.paddingRight = pageBefore.paddingRight
  pageBefore = null
}

/**
 * Keeps the window inside what is really visible. On a phone the on-screen keyboard and the
 * browser's own bars change the visible height (`vh` does not follow them), so the frame that
 * holds the window is fitted to the visual viewport: a sheet stays above the keyboard instead
 * of sliding under it, and iOS has no reason to shift the whole screen. Browsers do not always
 * report the keyboard's final size in one event (Chrome on iPhone), so the fit is repeated
 * once the keyboard has finished moving.
 */
function useFitToVisibleArea(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current
    const vv = window.visualViewport
    if (!el || !vv) return
    const fit = () => {
      el.style.top = `${vv.offsetTop}px`
      el.style.height = `${vv.height}px`
      el.style.bottom = 'auto'
    }
    const timers: number[] = []
    const fitAfterKeyboard = () => {
      timers.splice(0).forEach(clearTimeout)
      for (const ms of [100, 350, 700]) timers.push(window.setTimeout(fit, ms))
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    document.addEventListener('focusin', fitAfterKeyboard)
    document.addEventListener('focusout', fitAfterKeyboard)
    return () => {
      timers.forEach(clearTimeout)
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
      document.removeEventListener('focusin', fitAfterKeyboard)
      document.removeEventListener('focusout', fitAfterKeyboard)
    }
  }, [ref])
}

/**
 * On a phone, iOS draws the page itself — not the window, which is fixed to the visible area —
 * under its see-through keyboard and browser bars. A white floor laid over the page there makes
 * that strip read as the sheet carrying on, instead of a slice of the page showing through.
 */
function PageFloor({ layer }: { layer: string }) {
  const view = window.innerHeight
  return (
    <div
      data-print-hide
      aria-hidden="true"
      // same layer as the window and placed before it: over the page, under the window
      className={clsx('pointer-events-none absolute inset-x-0 bg-white sm:hidden', layer)}
      style={{ top: window.scrollY - view, height: view * 3 }}
    />
  )
}

export function Modal({
  onClose,
  size = 'md',
  layer = 'z-[110]',
  labelledBy,
  printable = false,
  tall = false,
  fullscreen = false,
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
  /**
   * A window whose content grows while one works in it (a long form, a text that is being
   * written): it keeps one height and scrolls inside, instead of growing and moving about.
   */
  tall?: boolean
  /**
   * An editor one works in many times a day (a new post): on a phone it takes the whole
   * screen, like a messenger's compose screen, so nothing floats or moves while typing; on a
   * computer it is a tall window.
   */
  fullscreen?: boolean
  children: ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null)
  useFitToVisibleArea(frame)

  useEffect(() => {
    lockPage()
    return unlockPage
  }, [])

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
    <>
      <PageFloor layer={layer} />
      <div
        data-print-root={printable || undefined}
        className={clsx('fixed inset-0 overscroll-contain', layer)}
      >
        {printable && <style>{PRINT_CSS}</style>}
        <div
          data-print-hide={printable || undefined}
          className="absolute inset-0 touch-none bg-black/40 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          ref={frame}
          data-print-frame={printable || undefined}
          className="pointer-events-none absolute inset-0 flex items-end justify-center sm:items-center sm:p-4"
        >
          <div
            data-print-sheet={printable || undefined}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className={clsx(
              // heights are shares of the visible area (see useFitToVisibleArea), not of `vh`
              // overflow-clip, not -hidden: iOS scrolls a hidden-overflow box to show a focused
              // field, which slid the window's heading out of sight
              'pointer-events-auto relative flex w-full flex-col overflow-clip bg-white shadow-2xl sm:max-h-[90%] sm:rounded-3xl',
              fullscreen
                ? 'h-full sm:h-[min(52rem,90%)]'
                : clsx('max-h-[92%] rounded-t-3xl', tall && 'h-[92%] sm:h-[min(52rem,90%)]'),
              SIZES[size]
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </>,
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
        'min-h-0 flex-1 overflow-y-auto overscroll-contain',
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
