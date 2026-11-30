'use client'

import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import {
  BellRing,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  Hourglass,
  MessageCircle,
  Send,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import type { AttentionId, AttentionItem } from '@/lib/b2b/dashboardRules'

const TEXT: Record<AttentionId, { title: string; detail: string }> = {
  joinRequests: { title: 'attJoinRequests', detail: 'attJoinRequestsDetail' },
  unreadReplies: { title: 'attUnreadReplies', detail: 'attUnreadRepliesDetail' },
  notInvited: { title: 'attNotInvited', detail: 'attNotInvitedDetail' },
  waitingActivation: { title: 'attWaiting', detail: 'attWaitingDetail' },
  inactive: { title: 'attInactive', detail: 'attInactiveDetail' },
  completion: { title: 'attCompletion', detail: 'attCompletionDetail' },
}

const ICONS: Record<AttentionId, LucideIcon> = {
  joinRequests: UserPlus,
  unreadReplies: MessageCircle,
  notInvited: Send,
  waitingActivation: Hourglass,
  inactive: BellRing,
  completion: ClipboardCheck,
}

/** What needs a person now, most urgent first, each with the way to deal with it. */
export function AttentionList({ items }: { items: AttentionItem[] }) {
  const t = useTranslations('b2b.pages.dashboard')

  if (items.length === 0) {
    return (
      <section
        aria-label={t('attentionTitle')}
        className="flex items-center gap-4 rounded-3xl border border-gray-100 bg-white px-5 py-5 shadow-sm"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100">
          <CircleCheck className="h-6 w-6 text-emerald-600" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-gray-900">{t('attentionClear')}</p>
          <p className="text-xs text-gray-500">{t('attentionClearDetail')}</p>
        </div>
      </section>
    )
  }

  return (
    <section
      aria-labelledby="attention-title"
      className="rounded-3xl border border-gray-100 bg-white shadow-sm"
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6">
        <h2 id="attention-title" className="text-base font-bold text-gray-900">
          {t('attentionTitle')}
        </h2>
        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600 tabular-nums">
          {items.length}
        </span>
      </div>
      <ul className="mt-2 divide-y divide-gray-100 pb-1">
        {items.map((item) => {
          const text = TEXT[item.id]
          const Icon = ICONS[item.id]
          const value = item.id === 'completion' ? `${item.count}%` : String(item.count)
          const alert = item.severity === 'alert'
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                className="group flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-gray-50 sm:px-6"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                    alert ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-snug text-gray-900">
                    {t(text.title)}
                  </span>
                  <span className="block text-xs leading-snug text-gray-500">{t(text.detail)}</span>
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                    alert ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {value}
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-gray-300 transition-colors group-hover:text-gray-500"
                  aria-hidden="true"
                />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
