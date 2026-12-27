import { clsx } from 'clsx'

/** The rule that opens a block of the design. */
export function SectionLine({
  label,
  number,
  total = 4,
  dark,
}: {
  label: string
  /** Left out for a block that is not one of the numbered ones. */
  number?: number
  total?: number
  dark?: boolean
}) {
  return (
    <div
      className={clsx(
        'flex justify-between border-t pt-4 text-sm',
        dark ? 'border-white/30 text-white' : 'border-[#0f1614]/60 text-[#0f1614]'
      )}
    >
      <p>{label}</p>
      {number !== undefined && (
        <p className={dark ? 'text-white/55' : 'text-[#0f1614]/50'} aria-hidden="true">
          0{number} / 0{total}
        </p>
      )}
    </div>
  )
}
