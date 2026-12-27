import { useTranslations } from 'next-intl'
import { BookingScreen, PhoneGradients } from './phoneParts'
import { CentreScreen } from './screens'

/**
 * Two screens of the app from the designer's frame: the centre's page and the booking form.
 * An illustration with invented data.
 */
export function BookingPhones() {
  const t = useTranslations('landing.design.phones')

  return (
    <svg viewBox="0 0 452 560" className="h-auto w-full" role="img" aria-label={t('alt')}>
      <defs>
        <PhoneGradients ids="hero-phones" />
      </defs>

      {/* the booking form stands behind */}
      <g transform="translate(212 1)">
        <BookingScreen ids="hero-phones" />
      </g>

      {/* the centre's page stands in front */}
      <g transform="translate(0 57)">
        <CentreScreen ids="hero-phones" />
      </g>
    </svg>
  )
}
