import { clsx } from 'clsx'
import { AlertCircle } from 'lucide-react'

export const inputClass = (invalid?: boolean) =>
  clsx(
    'block h-[52px] w-full rounded-2xl border bg-white px-4 text-base text-[#0f1614] placeholder:text-[#a5ada9]',
    'focus:border-[#35695b] focus:outline-none focus:ring-2 focus:ring-[#35695b]/25',
    invalid ? 'border-[#c4453a]' : 'border-[#e2e2dd]'
  )

export const LABEL = 'mb-2 block text-sm font-medium'

export const PRIMARY_BUTTON =
  'flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#35695b] px-6 text-[15px] font-semibold text-white hover:bg-[#2b574b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35695b] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'

export function FieldError({ id, children }: { id: string; children?: React.ReactNode }) {
  if (!children) return null
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm text-[#b23a30]">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

export function ErrorBanner({ children }: { children: React.ReactNode }) {
  if (!children) return null
  return (
    <div
      role="alert"
      className="mb-5 flex items-start gap-2 rounded-2xl border border-[#efc7c2] bg-[#fdf0ee] px-4 py-3 text-sm text-[#9f3229]"
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  )
}

/** "Step 1 of 3" with its bars. */
export function Steps({
  current,
  total,
  label,
}: {
  current: number
  total: number
  label: string
}) {
  return (
    <div className="mb-5">
      <p className="text-xs text-[#6b736f]">{label}</p>
      <div className="mt-2 flex gap-1.5" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={clsx(
              'h-1 flex-1 rounded-full',
              i < current ? 'bg-[#35695b]' : 'bg-[#e2e2dd]'
            )}
          />
        ))}
      </div>
    </div>
  )
}

export function OrDivider({ label }: { label: string }) {
  return (
    <div className="my-5 flex items-center gap-3">
      <div className="flex-1 border-t border-[#0f1614]/10" />
      <span className="text-xs text-[#7c8581]">{label}</span>
      <div className="flex-1 border-t border-[#0f1614]/10" />
    </div>
  )
}

interface GoogleButtonProps {
  label: string
  loading: boolean
  disabled: boolean
  onClick: () => void
}

export function GoogleButton({ label, loading, disabled, onClick }: GoogleButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-full border border-[#e2e2dd] bg-white px-6 text-[15px] font-semibold hover:bg-[#fbfbf9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35695b] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? (
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#d9d9d3] border-t-[#35695b]" />
      ) : (
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path
            d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
            fill="#4285F4"
          />
          <path
            d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
            fill="#34A853"
          />
          <path
            d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
            fill="#FBBC05"
          />
          <path
            d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z"
            fill="#EA4335"
          />
        </svg>
      )}
      {label}
    </button>
  )
}
