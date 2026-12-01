import { clsx } from 'clsx'

/**
 * The look of the product's buttons and form controls, as plain class strings.
 * Components (Button, Field, Modal) and pages that cannot use a component both take them from here,
 * so there is one source of truth. Tailwind only sees class names written out in full, so every
 * variant lists its classes here instead of building them from parts.
 */

/** The main button: big, rounded, easy to hit. Also used on links. */
export const primaryButtonClass =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary-600/20 transition-all hover:-translate-y-0.5 hover:bg-primary-700 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:opacity-60 disabled:shadow-none disabled:hover:translate-y-0'

/** The quiet button next to it. */
export const secondaryButtonClass =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:opacity-60'

const VARIANTS = {
  primary: primaryButtonClass,
  secondary: secondaryButtonClass,
  soft: 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-gray-100 px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:opacity-60',
  danger:
    'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-rose-500/20 transition-colors hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 disabled:opacity-60 disabled:shadow-none',
} as const

export type ButtonVariant = keyof typeof VARIANTS

export function buttonClass(variant: ButtonVariant = 'primary', block = false): string {
  // `block` is the footer size: two buttons share the row and are taller.
  return clsx(VARIANTS[variant], block && 'min-h-[48px] flex-1 py-3')
}

export const inputClass =
  'w-full rounded-2xl border border-gray-200 px-4 py-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-400 disabled:bg-gray-50 disabled:text-gray-500'
export const textareaClass = `${inputClass} resize-none`
export const selectClass = `${inputClass} bg-white`
export const labelClass = 'mb-1.5 block text-sm font-semibold text-gray-700'
/** the same controls on pages that follow the visitor's dark theme (the public marketplace) */
export const themedInputClass = `${inputClass} dark:border-gray-700 dark:bg-gray-800 dark:text-white`
