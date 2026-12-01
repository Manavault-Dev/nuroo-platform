import { clsx } from 'clsx'
import { buttonClass, type ButtonVariant } from '@/components/ui/styles'
import { Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

/** Every button of the product is one of these: a page picks a variant and never writes its own padding, radius or shadow. */

export { primaryButtonClass, secondaryButtonClass, buttonClass } from '@/components/ui/styles'
export type { ButtonVariant } from '@/components/ui/styles'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  /** fills its share of a footer row */
  block?: boolean
  /** shows a spinner and blocks a second click */
  loading?: boolean
  children: ReactNode
}

export function Button({
  variant = 'primary',
  block = false,
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(buttonClass(variant, block), className)}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}
