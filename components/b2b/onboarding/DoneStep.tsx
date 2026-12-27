import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Check, Minus } from 'lucide-react'
import { PRIMARY_BUTTON } from '@/components/b2b/auth/parts'
import { HINT, TITLE } from './ui'

/** What is really true about the new cabinet, as the server reports it. */
export interface Readiness {
  /** `null` when the server could not be asked. */
  isPublic: boolean | null
  isBookable: boolean
  hasSchedule: boolean | null
  calendarConnected: boolean
}

export function DoneStep({
  orgId,
  specialist,
  readiness,
  hoursSummary,
  busy,
  onOpen,
}: {
  orgId: string
  specialist: boolean
  readiness: Readiness
  /** "Mon–Fri, 09:00–18:00", when the hours were set just now. */
  hoursSummary: string | null
  busy: boolean
  onOpen: () => void
}) {
  const t = useTranslations('b2b.onboarding')
  const locale = useLocale()
  const [copied, setCopied] = useState(false)
  const [link, setLink] = useState('')
  const { isPublic, isBookable, hasSchedule, calendarConnected } = readiness

  const share = async () => {
    const url = `${window.location.origin}/${locale}/marketplace/${orgId}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      // No clipboard access: show the link so it can be copied by hand.
      setLink(url)
    }
  }

  const rows: { ok: boolean; text: string }[] = []
  if (isPublic !== null) {
    rows.push({ ok: isPublic, text: t(isPublic ? 'rowPublished' : 'rowHidden') })
  }
  if (specialist) {
    if (hasSchedule !== null) {
      const set = hoursSummary ? t('rowHours', { hours: hoursSummary }) : t('rowHoursSet')
      rows.push({ ok: hasSchedule, text: hasSchedule ? set : t('rowNoHours') })
    }
    const calendar = t(calendarConnected ? 'rowCalendar' : 'rowNoCalendar')
    rows.push({ ok: calendarConnected, text: calendar })
  }
  const lead =
    isPublic === null
      ? 'createdLead'
      : !isPublic
        ? 'doneHidden'
        : isBookable
          ? 'doneBookable'
          : 'doneListed'

  return (
    <div>
      <h1 className={TITLE}>{t('doneTitle')}</h1>
      <p className={HINT}>{t(lead)}</p>

      <ul className="mt-4 divide-y divide-[#0f1614]/10">
        {rows.map((row) => (
          <li key={row.text} className="flex items-center gap-3 py-3 text-sm">
            {row.ok ? (
              <Check className="h-4 w-4 shrink-0 text-[#35695b]" aria-hidden="true" />
            ) : (
              <Minus className="h-4 w-4 shrink-0 text-[#a5ada9]" aria-hidden="true" />
            )}
            <span className={row.ok ? '' : 'text-[#7c8581]'}>{row.text}</span>
          </li>
        ))}
      </ul>

      <button type="button" disabled={busy} onClick={onOpen} className={`mt-4 ${PRIMARY_BUTTON}`}>
        {t('openCabinet')}
      </button>
      {isPublic && (
        <button
          type="button"
          onClick={share}
          className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-full border border-[#e2e2dd] bg-white text-[15px] font-semibold hover:bg-[#fbfbf9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35695b]"
        >
          <span aria-live="polite">{t(copied ? 'linkCopied' : 'share')}</span>
        </button>
      )}
      {link && <p className="mt-2 break-all text-center text-sm text-[#4b524f]">{link}</p>}
    </div>
  )
}
