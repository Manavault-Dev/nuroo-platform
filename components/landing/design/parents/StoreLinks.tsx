import { useTranslations } from 'next-intl'

const APP_STORE = 'https://apps.apple.com/us/app/nuroo-ai/id6753772410'
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=nuroo.app&pcampaignid=web_share'

const BUTTON =
  'nm-btn flex grow items-center justify-center gap-3.5 rounded-2xl border border-white/20 bg-black/40 py-2 text-left text-white hover:bg-black/60 sm:grow-0'

const SIZES = {
  normal: { button: 'min-h-[64px] px-6', icon: 'h-8 w-8', name: 'text-xl' },
  large: { button: 'min-h-[76px] px-9', icon: 'h-10 w-10', name: 'text-2xl' },
}

/** The two store buttons, dark as the designer drew them. */
export function StoreLinks({
  className = '',
  size = 'normal',
}: {
  className?: string
  /** `large` where downloading the app is the one thing the block asks for. */
  size?: keyof typeof SIZES
}) {
  const t = useTranslations('landing.storeButtons')
  const { button, icon, name } = SIZES[size]

  const label = (prefix: string, store: string) => (
    <span>
      <span className="block text-xs text-white/65">{prefix}</span>
      <span className={`block font-semibold leading-tight ${name}`}>{store}</span>
    </span>
  )

  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      <a
        href={APP_STORE}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('appStoreAria')}
        className={`${BUTTON} ${button}`}
      >
        <svg className={icon} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zm-5.02-13.03c.15-2.23 1.66-4.07 3.74-4.25-.29 2.58-2.34 4.5-3.74 4.25z" />
        </svg>
        {label(t('appStorePrefix'), 'App Store')}
      </a>
      <a
        href={GOOGLE_PLAY}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('googlePlayAria')}
        className={`${BUTTON} ${button}`}
      >
        <svg className={icon} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M3 20.5v-17c0-.59.34-1.11.84-1.35L13.69 12 3.84 21.85c-.5-.25-.84-.76-.84-1.35z"
            fill="#4285F4"
          />
          <path d="M16.81 15.12L6.05 21.34l8.49-8.49 2.27 2.27z" fill="#34A853" />
          <path
            d="M20.16 10.81c.34.27.59.69.59 1.19 0 .5-.22.9-.57 1.18L17.89 14.5l-2.5-2.5 2.5-2.5 2.27 1.31z"
            fill="#FBBC04"
          />
          <path d="M16.81 8.88L6.05 2.66l8.49 8.49 2.27-2.27z" fill="#EA4335" />
        </svg>
        {label(t('googlePlayPrefix'), 'Google Play')}
      </a>
    </div>
  )
}
