'use client'

import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { useTranslations } from 'next-intl'
import { ArrowRight, Download } from 'lucide-react'

/**
 * The "install the app, then open it" part shared by every public invitation page
 * (a personal child invite and the organization's group link). The link itself
 * can only finish in the app, so the page's whole job is to get the parent there.
 */

const APP_STORE_URL = 'https://apps.apple.com/us/app/nuroo-ai/id6753772410'
const GOOGLE_PLAY_URL =
  'https://play.google.com/store/apps/details?id=nuroo.app&pcampaignid=web_share'

export type JoinPlatform = 'ios' | 'android' | 'desktop'

function detectPlatform(userAgent: string): JoinPlatform {
  if (/Android/i.test(userAgent)) return 'android'
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios'
  return 'desktop'
}

/** null until mounted: the user agent is unknown during SSR, so don't guess. */
export function useJoinPlatform(): { platform: JoinPlatform | null; qrDataUrl: string | null } {
  const [platform, setPlatform] = useState<JoinPlatform | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)

  useEffect(() => {
    const detected = detectPlatform(navigator.userAgent)
    setPlatform(detected)
    if (detected === 'desktop') {
      QRCode.toDataURL(window.location.href, { width: 176, margin: 1 })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(null))
    }
  }, [])

  return { platform, qrDataUrl }
}

export function JoinPageBackground({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden bg-gradient-to-b from-primary-50/60 via-white to-violet-50/40 flex items-center justify-center p-4 sm:p-6">
      <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary-200/30 blur-3xl" />
      <div className="absolute -bottom-20 -left-20 w-64 h-64 rounded-full bg-primary-100/40 blur-3xl" />
      <div className="absolute top-1/2 -left-16 w-48 h-48 rounded-full bg-amber-100/40 blur-3xl" />
      <div className="relative w-full flex items-center justify-center">{children}</div>
    </div>
  )
}

function StoreLink({
  href,
  label,
  store,
  onClick,
}: {
  href: string
  label: string
  store: string
  onClick?: () => void
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      className="w-full flex items-center justify-center gap-3 min-h-[56px] px-5 py-3.5 bg-gray-900 hover:bg-black text-white font-semibold rounded-2xl shadow-md shadow-gray-900/10 transition-all hover:-translate-y-0.5"
    >
      <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
      <span className="flex flex-col items-start leading-tight text-left">
        <span className="text-[11px] font-normal text-gray-300">{label}</span>
        <span className="text-base">{store}</span>
      </span>
    </a>
  )
}

function StepLabel({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 mb-3 text-left">
      <span className="w-7 h-7 rounded-full bg-primary-100 text-primary-700 text-xs font-bold flex items-center justify-center shrink-0">
        {n}
      </span>
      <p className="text-sm font-semibold text-gray-800">{children}</p>
    </div>
  )
}

export function InstallAndOpen({
  platform,
  qrDataUrl,
  deepLink,
  onOpenClick,
  onStoreClick,
}: {
  platform: JoinPlatform | null
  qrDataUrl: string | null
  /** nuroo://… address the app registers. */
  deepLink: string
  onOpenClick?: () => void
  onStoreClick?: (store: 'app_store' | 'google_play') => void
}) {
  const t = useTranslations('joinPage')
  const [openFailed, setOpenFailed] = useState(false)
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    // If the app took over, the page goes to the background — that cancels the
    // "app did not open" fallback.
    const cancel = () => {
      if (document.visibilityState === 'hidden' && openTimer.current) {
        clearTimeout(openTimer.current)
        openTimer.current = null
      }
    }
    document.addEventListener('visibilitychange', cancel)
    window.addEventListener('pagehide', cancel)
    return () => {
      document.removeEventListener('visibilitychange', cancel)
      window.removeEventListener('pagehide', cancel)
      if (openTimer.current) clearTimeout(openTimer.current)
    }
  }, [])

  const handleOpen = () => {
    onOpenClick?.()
    setOpenFailed(false)
    window.location.href = deepLink
    // A custom-scheme link fails silently when the app is not installed, so the
    // button would look dead. If this page is still in front shortly after, say so.
    if (openTimer.current) clearTimeout(openTimer.current)
    openTimer.current = setTimeout(() => {
      if (document.visibilityState === 'visible') setOpenFailed(true)
    }, 1800)
  }

  const storeLinks = (
    <div className="space-y-2.5">
      {platform !== 'android' && (
        <StoreLink
          href={APP_STORE_URL}
          label={t('storeAppStoreLabel')}
          store="App Store"
          onClick={() => onStoreClick?.('app_store')}
        />
      )}
      {platform !== 'ios' && (
        <StoreLink
          href={GOOGLE_PLAY_URL}
          label={t('storeGooglePlayLabel')}
          store="Google Play"
          onClick={() => onStoreClick?.('google_play')}
        />
      )}
    </div>
  )

  // The app cannot be opened from a desktop browser: a code to scan with the
  // phone instead of a button that would do nothing.
  if (platform === 'desktop') {
    return (
      <div>
        {qrDataUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrDataUrl}
            alt=""
            width={176}
            height={176}
            className="mx-auto mb-4 rounded-2xl border border-gray-100 p-2 shadow-sm"
          />
        )}
        <p className="text-sm text-gray-500 mb-6">{t('openOnPhone')}</p>
        {storeLinks}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <StepLabel n={1}>{t('stepInstall')}</StepLabel>
        {storeLinks}
      </div>

      <div>
        <StepLabel n={2}>{t('stepOpen')}</StepLabel>
        <button
          onClick={handleOpen}
          className="w-full min-h-[56px] flex items-center justify-center gap-2 px-6 py-3.5 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-2xl shadow-md shadow-primary-600/25 transition-all hover:-translate-y-0.5"
        >
          {t('openApp')}
          <ArrowRight className="w-4 h-4" />
        </button>
        {openFailed ? (
          <div
            role="alert"
            className="mt-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-2xl px-4 py-3 text-left"
          >
            <p className="font-semibold">{t('openFailedTitle')}</p>
            <p className="mt-0.5">{t('openFailedBody')}</p>
          </div>
        ) : (
          <p className="mt-3 text-xs text-gray-400">{t('openHint')}</p>
        )}
      </div>
    </div>
  )
}
