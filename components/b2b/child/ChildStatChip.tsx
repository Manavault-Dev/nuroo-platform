'use client'

export function StatChip({
  icon,
  label,
  value,
  color = 'gray',
}: {
  icon: React.ReactNode
  label: string
  value: string | number
  color?: string
}) {
  const colors: Record<string, string> = {
    teal: 'bg-teal-50  text-teal-700  border-teal-100',
    green: 'bg-green-50 text-green-700 border-green-100',
    blue: 'bg-blue-50  text-blue-700  border-blue-100',
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    gray: 'bg-gray-50  text-gray-700  border-gray-100',
  }
  return (
    <div
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-medium ${colors[color] ?? colors.gray}`}
    >
      {icon}
      <span className="text-xs text-current opacity-70">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}

// ── Tab: Overview ─────────────────────────────────────────────────────────────

/**
 * The complete set of option keys that the mobile app stores in Firestore.
 * ONLY these short lowercase keys should be translated via the options lookup.
 * Any other string (free text: names, addresses, dates, notes) must pass through unchanged.
 */
