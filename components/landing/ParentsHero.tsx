import Image from 'next/image'
import { CalendarCheck, Sparkles } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { AppStoreButton } from './AppStoreButton'
import { GooglePlayButton } from './GooglePlayButton'
import { CARD } from './parts'

const CHIPS = [
  { key: 'speech', colour: 'bg-[#e6f2ef] text-[#2a6359]' },
  { key: 'motor', colour: 'bg-[#fdf1e1] text-[#a86310]' },
  { key: 'social', colour: 'bg-[#e8f0fc] text-[#2f5fb3]' },
  { key: 'behaviour', colour: 'bg-[#fdeaef] text-[#b23a5c]' },
] as const

/** The first screen for parents: what the app helps with, and where to get it. */
export function ParentsHero() {
  const t = useTranslations('landing.forParents.hero')

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#dcd3ff] via-[#ece8ff] to-white pb-16 pt-28 dark:from-[#1a1635] dark:via-[#14122a] dark:to-gray-900 md:pt-32 lg:pb-24">
      <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
        <p className="inline-block rounded-full bg-white px-5 py-2 text-sm font-semibold text-gray-900 shadow-md shadow-[#3b2f8f]/10 dark:bg-gray-800 dark:text-white">
          {t('badge')}
        </p>
        <h1 className="mt-6 text-balance text-4xl font-extrabold leading-[1.1] tracking-tight text-[#1f1a4d] dark:text-white sm:text-5xl lg:text-7xl">
          {t('titleStart')}{' '}
          <span className="text-[#5b46c8] dark:text-[#a996ff]">{t('titleAccent')}</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-balance text-lg leading-relaxed text-[#48406e] dark:text-gray-300">
          {t('subtitle')}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <AppStoreButton />
          <GooglePlayButton />
        </div>
        <Link
          href="/marketplace"
          prefetch={false}
          className="mt-4 inline-block text-sm font-semibold text-[#1f1a4d] underline underline-offset-4 dark:text-gray-200"
        >
          {t('catalog')}
        </Link>
      </div>

      {/* Stands in for the designer's screens until we have the files. The data is invented. */}
      <figure className="mx-auto mt-12 max-w-5xl px-4 sm:px-6">
        <div className="grid items-center gap-4 md:grid-cols-[1fr_1.2fr_1fr]">
          <div className={`${CARD} md:-rotate-3`}>
            <p className="text-sm font-bold text-gray-900 dark:text-white">{t('areasTitle')}</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {CHIPS.map((chip) => (
                <li
                  key={chip.key}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${chip.colour}`}
                >
                  {t(chip.key)}
                </li>
              ))}
            </ul>
          </div>

          <div className="z-10 text-center">
            <Image
              src="/mascot-6.svg"
              alt=""
              width={220}
              height={220}
              priority
              className="mx-auto h-40 w-40 md:h-52 md:w-52"
            />
            <div className={`${CARD} -mt-2 text-left`}>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#5b46c8]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {t('recommended')}
              </p>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">{t('program')}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('programMeta')}</p>
            </div>
          </div>

          <div className={`${CARD} md:rotate-3`}>
            <p className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
              <CalendarCheck className="h-4 w-4 text-[#2f7d6d]" aria-hidden="true" />
              {t('bookingTitle')}
            </p>
            <p className="mt-3 rounded-2xl bg-[#e6f2ef] px-4 py-3 text-sm font-medium text-gray-800 dark:bg-gray-700 dark:text-gray-100">
              {t('bookingText')}
            </p>
          </div>
        </div>
        <figcaption className="mt-5 text-center text-xs text-[#6a628f] dark:text-gray-500">
          {t('example')}
        </figcaption>
      </figure>
    </section>
  )
}
