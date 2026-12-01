'use client'

export function CategoryChip({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${
        active
          ? 'bg-primary-600 text-white'
          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-primary-400'
      }`}
    >
      {label}
    </button>
  )
}

export function EmptyMsg({
  icon,
  text,
  hint,
}: {
  icon: React.ReactNode
  text: string
  hint: string
}) {
  return (
    <div className="text-center py-20">
      <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-primary-50 dark:bg-primary-900/20 [&>svg]:mx-0 [&>svg]:mb-0 [&>svg]:h-9 [&>svg]:w-9 [&>svg]:text-primary-400">
        {icon}
      </div>
      <p className="text-gray-500 font-semibold text-lg">{text}</p>
      <p className="text-gray-400 text-sm mt-1">{hint}</p>
    </div>
  )
}

// ─── Center card ─────────────────────────────────────────────────────────────

export function StarRating({ rating, count }: { rating: number; count: number }) {
  const full = Math.floor(rating)
  const half = rating - full >= 0.5
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <svg
            key={i}
            className={`w-3.5 h-3.5 ${i <= full ? 'text-amber-400' : i === full + 1 && half ? 'text-amber-300' : 'text-gray-200 dark:text-gray-700'}`}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
        ))}
      </div>
      <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
        {rating.toFixed(1)}
      </span>
      <span className="text-xs text-gray-400">
        ({count} {count === 1 ? 'отзыв' : count < 5 ? 'отзыва' : 'отзывов'})
      </span>
    </div>
  )
}
