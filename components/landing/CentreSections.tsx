import { CalendarCheck, ChevronDown, ClipboardCheck, FolderHeart } from 'lucide-react'
import { Megaphone, Search, Users, Wallet } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { CARD, Heading } from './parts'

/** The blocks of the home page for centres: what they get, how to start, and the questions. */

const FEATURES = [
  { key: 'attendance', icon: ClipboardCheck, span: 'lg:col-span-2' },
  { key: 'news', icon: Megaphone, span: 'lg:col-span-2' },
  { key: 'groups', icon: Users, span: 'lg:col-span-2' },
  { key: 'children', icon: FolderHeart, span: 'lg:col-span-3' },
  { key: 'catalog', icon: Search, span: 'lg:col-span-3' },
] as const

// a small picture of a week: which cell of the grid is busy, and its colour
const WEEK = [
  'bg-[#8fd0c4]',
  'bg-transparent',
  'bg-[#b7a8f5]',
  'bg-transparent',
  'bg-[#8fd0c4]',
  'bg-transparent',
  'bg-[#f6c58b]',
  'bg-transparent',
  'bg-[#f2a7b8]',
  'bg-transparent',
]

export function CentreFeatures() {
  const t = useTranslations('landing.centre.features')

  return (
    <section id="features" className="scroll-mt-20 bg-white py-16 dark:bg-gray-900 lg:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading
          eyebrow={t('eyebrow')}
          title={t('title')}
          accent={t('accent')}
          subtitle={t('subtitle')}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <article className={`${CARD} sm:col-span-2 lg:col-span-4`}>
            <CalendarCheck className="h-6 w-6 text-[#2f7d6d]" aria-hidden="true" />
            <h3 className="mt-3 text-xl font-bold text-gray-900 dark:text-white">
              {t('scheduleTitle')}
            </h3>
            <p className="mt-1.5 text-gray-600 dark:text-gray-300">{t('scheduleText')}</p>
            <div className="mt-5 grid grid-cols-5 gap-2" aria-hidden="true">
              {WEEK.map((colour, i) => (
                <div
                  key={i}
                  className="h-10 rounded-xl border border-dashed border-gray-200 p-1 dark:border-gray-700"
                >
                  <div className={`h-full w-full rounded-lg ${colour}`} />
                </div>
              ))}
            </div>
          </article>

          <article className="rounded-3xl bg-gradient-to-br from-[#3a8577] to-[#24554d] p-6 text-white shadow-lg shadow-[#24554d]/25 sm:col-span-2 lg:col-span-2">
            <Wallet className="h-6 w-6" aria-hidden="true" />
            <h3 className="mt-3 text-xl font-bold">{t('paymentsTitle')}</h3>
            <p className="mt-1.5 text-white/85">{t('paymentsText')}</p>
          </article>

          {FEATURES.map(({ key, icon: Icon, span }) => (
            <article key={key} className={`${CARD} ${span}`}>
              <Icon className="h-6 w-6 text-[#5b46c8] dark:text-[#a996ff]" aria-hidden="true" />
              <h3 className="mt-3 text-lg font-bold text-gray-900 dark:text-white">
                {t(`${key}Title`)}
              </h3>
              <p className="mt-1.5 text-gray-600 dark:text-gray-300">{t(`${key}Text`)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

export function StartSteps() {
  const t = useTranslations('landing.centre.steps')

  return (
    <section id="start" className="scroll-mt-20 bg-[#f7f6fd] py-16 dark:bg-gray-950 lg:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading eyebrow={t('eyebrow')} title={t('title')} accent={t('accent')} />
        <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <li key={n} className={`${CARD} relative`}>
              <span
                className="absolute right-5 top-3 text-6xl font-extrabold text-[#ece8ff] dark:text-gray-700"
                aria-hidden="true"
              >
                {n}
              </span>
              <h3 className="relative mt-10 text-lg font-bold text-gray-900 dark:text-white">
                {t(`title${n}`)}
              </h3>
              <p className="relative mt-2 text-gray-600 dark:text-gray-300">{t(`text${n}`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export const CENTRE_FAQ = [1, 2, 3, 4, 5, 6] as const
export const PARENT_FAQ = [1, 2, 3, 4, 5] as const

export function Faq({
  namespace = 'landing.centre.faq',
  numbers = CENTRE_FAQ,
}: {
  namespace?: string
  numbers?: readonly number[]
}) {
  const t = useTranslations(namespace)

  return (
    <section id="faq" className="scroll-mt-20 bg-white py-16 dark:bg-gray-900 lg:py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Heading eyebrow="FAQ" title={t('title')} accent={t('accent')} />
        <div className="space-y-3">
          {numbers.map((n) => (
            <details key={n} className={`${CARD} group !p-0`}>
              <summary className="flex cursor-pointer list-none items-center gap-4 px-6 py-5 font-bold text-gray-900 dark:text-white [&::-webkit-details-marker]:hidden">
                <span className="flex-1">{t(`q${n}`)}</span>
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-[#2f7d6d] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="px-6 pb-5 text-gray-600 dark:text-gray-300">{t(`a${n}`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Who the director would be trusting. The legal name and address are the offer's own. */
export function About() {
  const t = useTranslations('landing.centre.about')

  return (
    <section id="about" className="scroll-mt-20 bg-[#f7f6fd] py-16 dark:bg-gray-950 lg:py-24">
      <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
        <Heading eyebrow={t('eyebrow')} title={t('title')} accent={t('accent')} />
        <p className="text-lg leading-relaxed text-gray-700 dark:text-gray-300">{t('text')}</p>
        <address className="mt-6 not-italic text-sm text-gray-500 dark:text-gray-400">
          {t('company')}
          <br />
          {t('address')}
        </address>
        <p className="mt-4 flex justify-center gap-5 text-sm font-semibold text-[#2a6359] dark:text-teal-300">
          <Link href="/privacy" prefetch={false} className="underline underline-offset-4">
            {t('privacy')}
          </Link>
          <Link href="/legal/terms" prefetch={false} className="underline underline-offset-4">
            {t('terms')}
          </Link>
        </p>
      </div>
    </section>
  )
}
