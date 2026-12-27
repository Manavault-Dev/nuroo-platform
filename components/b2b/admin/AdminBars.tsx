'use client'

const count = (n: number) => n.toLocaleString('ru-RU')

/** A list of labelled numbers with a bar behind each, longest = the biggest. */
export function Bars({
  rows,
  empty = 'Пока нет данных',
}: {
  rows: { key: string; label: string; value: number; note?: string; muted?: boolean }[]
  empty?: string
}) {
  if (rows.length === 0) return <p className="text-sm text-gray-400">{empty}</p>
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className={`min-w-0 truncate ${r.muted ? 'text-gray-400' : 'text-gray-800'}`}>
              {r.label}
            </span>
            <span className="shrink-0 tabular-nums text-gray-600">
              {count(r.value)}
              {r.note && <span className="ml-2 text-xs text-gray-400">{r.note}</span>}
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-gray-100">
            <div
              className={`h-1.5 rounded-full ${r.muted ? 'bg-gray-300' : 'bg-primary-500'}`}
              style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
