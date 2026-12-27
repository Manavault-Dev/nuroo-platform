import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Calendar, Check } from 'lucide-react'
import { ErrorBanner, GoogleButton, PRIMARY_BUTTON, Steps } from '@/components/b2b/auth/parts'
import { apiClient } from '@/lib/b2b/api'
import { rememberCalendarReturn } from '@/lib/b2b/onboarding'
import { HINT, TEXT_BUTTON, TITLE } from './ui'

export function CalendarStep({
  orgId,
  failed,
  onDone,
}: {
  orgId: string
  /** Google sent them back without a connection. */
  failed: boolean
  onDone: () => void
}) {
  const t = useTranslations('b2b.onboarding')
  const [email, setEmail] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [problem, setProblem] = useState(failed)

  useEffect(() => {
    apiClient
      .getCalendarStatus()
      .then((status) => {
        setConnected(status.connected)
        setEmail(status.googleEmail ?? null)
      })
      .catch(() => undefined)
  }, [])

  const connect = async () => {
    setConnecting(true)
    setProblem(false)
    try {
      const { url } = await apiClient.getCalendarConnectUrl()
      rememberCalendarReturn(`/b2b/onboarding?step=calendar&orgId=${orgId}`)
      window.location.href = url
    } catch {
      setProblem(true)
      setConnecting(false)
    }
  }

  return (
    <div>
      <Steps current={3} total={3} label={t('step', { n: 3, total: 3 })} />
      <h1 className={TITLE}>{t('calendarTitle')}</h1>
      <p className={HINT}>{t('calendarText')}</p>

      <div className="mt-5">
        <ErrorBanner>{problem && t('calendarFailed')}</ErrorBanner>
        <div
          className={`rounded-3xl border bg-white p-5 ${connected ? 'border-[#35695b]' : 'border-[#e2e2dd]'}`}
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ecede9]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">Google Calendar</p>
              <p className={`truncate text-sm ${connected ? 'text-[#35695b]' : 'text-[#7c8581]'}`}>
                {connected
                  ? email
                    ? t('connectedAs', { email })
                    : t('connected')
                  : t('notConnected')}
              </p>
            </div>
          </div>
          <p className="mt-4 flex items-start gap-2 text-sm text-[#4b524f]">
            <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {t('calendarMeet')}
          </p>
        </div>

        <div className="mt-4">
          {connected ? (
            <button type="button" onClick={onDone} className={PRIMARY_BUTTON}>
              {t('finish')}
            </button>
          ) : (
            <>
              <GoogleButton
                label={t('connectCalendar')}
                loading={connecting}
                disabled={connecting}
                onClick={connect}
              />
              <p className="mt-2 text-center">
                <button type="button" onClick={onDone} className={TEXT_BUTTON}>
                  {t('skipCalendar')}
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
