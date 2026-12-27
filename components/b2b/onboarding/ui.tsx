import { clsx } from 'clsx'

export const TITLE = 'text-2xl font-semibold'
export const HINT = 'mt-2 text-[15px] leading-relaxed text-[#6b736f]'
export const TEXT_BUTTON =
  'min-h-[40px] text-sm font-semibold text-[#35695b] hover:underline disabled:opacity-50'

export function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={clsx(
        'min-h-[36px] rounded-full border px-4 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35695b] focus-visible:ring-offset-2',
        selected ? 'border-[#0f1614] bg-[#0f1614] text-white' : 'border-[#e2e2dd] bg-white'
      )}
    >
      {children}
    </button>
  )
}

export function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  hint?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35695b]"
    >
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-[#7c8581]">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={clsx(
          'relative h-6 w-10 shrink-0 rounded-full',
          checked ? 'bg-[#35695b]' : 'bg-[#cfcfc8]'
        )}
      >
        <span
          className={clsx(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white',
            checked ? 'left-[18px]' : 'left-0.5'
          )}
        />
      </span>
    </button>
  )
}
