import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { AppStoreButton } from './AppStoreButton'
import { GooglePlayButton } from './GooglePlayButton'

const POINTS = ['news', 'attendance', 'homework', 'booking'] as const

/** For the director: what the parents of their centre get. */
export function ParentsBand() {
  const t = useTranslations('landing.centre.parents')

  return (
    <section className="bg-white px-4 py-6 dark:bg-gray-900 sm:px-6">
      <div className="mx-auto max-w-6xl rounded-[2rem] bg-gradient-to-br from-[#14332e] via-[#1b3f43] to-[#22285a] px-6 py-12 text-white sm:px-12 lg:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t('title')}
          </h2>
          <p className="mt-3 text-balance text-lg text-white/80">{t('subtitle')}</p>
          <ul className="mx-auto mt-8 grid max-w-xl gap-3 text-left sm:grid-cols-2">
            {POINTS.map((key) => (
              <li key={key} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
                <Check className="h-5 w-5 shrink-0 text-[#8fd0c4]" aria-hidden="true" />
                <span className="text-sm font-medium">{t(key)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <AppStoreButton />
            <GooglePlayButton />
          </div>
        </div>
      </div>
    </section>
  )
}
