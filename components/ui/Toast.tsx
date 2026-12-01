import { AlertTriangle, CheckCircle2, XCircle, type LucideIcon } from 'lucide-react'
import type { ToastMsg } from '@/hooks/useToast'

const TOASTS: Record<string, { ring: string; badge: string; icon: LucideIcon }> = {
  error: { ring: 'border-rose-100', badge: 'bg-rose-100 text-rose-600', icon: XCircle },
  success: {
    ring: 'border-emerald-100',
    badge: 'bg-emerald-100 text-emerald-600',
    icon: CheckCircle2,
  },
  warn: { ring: 'border-amber-100', badge: 'bg-amber-100 text-amber-600', icon: AlertTriangle },
}

export function ToastContainer({ toasts }: { toasts: ToastMsg[] }) {
  if (!toasts.length) return null
  return (
    <div className="fixed bottom-6 right-6 z-[130] flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => {
        const look = TOASTS[t.kind] ?? TOASTS.success
        const Icon = look.icon
        return (
          <div
            key={t.id}
            role="status"
            className={`flex items-center gap-3 rounded-2xl border bg-white px-3.5 py-3 text-sm font-medium text-gray-800 shadow-xl animate-in slide-in-from-bottom-2 duration-200 ${look.ring}`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${look.badge}`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 break-words">{t.text}</span>
          </div>
        )
      })}
    </div>
  )
}
