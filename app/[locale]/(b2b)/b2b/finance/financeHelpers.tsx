'use client'

export type Tab = 'attendance' | 'invoices'

export type AttendanceStatus = 'present' | 'absent' | 'late' | null

export const isoDateFromNow = (daysFromNow = 0) => {
  const date = new Date()
  date.setDate(date.getDate() + daysFromNow)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const todayDate = () => isoDateFromNow()

export const tomorrowDate = () => isoDateFromNow(1)

export const resolveActiveTab = (tab: string | null, isAdmin: boolean): Tab => {
  if (tab === 'attendance') return 'attendance'
  if (tab === 'invoices' && isAdmin) return 'invoices'
  return isAdmin ? 'invoices' : 'attendance'
}

export const SUMMARY_TINT: Record<string, string> = {
  'text-primary-600': 'bg-primary-100',
  'text-amber-600': 'bg-amber-100',
  'text-red-600': 'bg-rose-100',
  'text-gray-900': 'bg-sky-100',
}

export function SummaryCard({
  icon,
  value,
  label,
  valueClass,
}: {
  icon: React.ReactNode
  value: number | string
  label: string
  valueClass: string
}) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${SUMMARY_TINT[valueClass] ?? 'bg-gray-100'}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium leading-tight text-gray-500">{label}</p>
        <p className={`mt-0.5 text-2xl font-bold leading-none tabular-nums ${valueClass}`}>
          {value}
        </p>
      </div>
    </div>
  )
}
