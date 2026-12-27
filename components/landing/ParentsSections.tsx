import Image from 'next/image'
import { Activity, BookOpen, Brain, CalendarCheck, Ear, HeartHandshake } from 'lucide-react'
import { MapPin, MessageCircle, Newspaper, PencilRuler, Users } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { AppStoreButton } from './AppStoreButton'
import { GooglePlayButton } from './GooglePlayButton'
import { CARD, Heading } from './parts'

/** The blocks of the parents' page. Areas and features are the ones the app really has. */

export function Assistant() {
  const t = useTranslations('landing.forParents.assistant')

  return (
    <section className="bg-white py-16 dark:bg-gray-900 lg:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <Heading
          eyebrow={t('eyebrow')}
          title={t('title')}
          accent={t('accent')}
          subtitle={t('subtitle')}
        />
        <div className="grid items-center gap-6 md:grid-cols-[1fr_1.4fr]">
          <Image src="/mascot-3.svg" alt="" width={260} height={260} className="mx-auto" />
          <div className="space-y-3">
            <p className="ml-auto max-w-sm rounded-3xl rounded-br-md bg-[#2a6359] px-5 py-3 text-white">
              {t('question')}
            </p>
            <p className="max-w-md rounded-3xl rounded-bl-md bg-[#f1eeff] px-5 py-3 text-gray-800 dark:bg-gray-800 dark:text-gray-100">
              {t('answer')}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t('example')}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

export function ParentSteps() {
  const t = useTranslations('landing.forParents.steps')

  return (
    <section id="start" className="scroll-mt-20 bg-[#f7f6fd] py-16 dark:bg-gray-950 lg:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading eyebrow={t('eyebrow')} title={t('title')} accent={t('accent')} />
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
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

const AREAS = [
  { key: 'speech', icon: MessageCircle },
  { key: 'social', icon: Users },
  { key: 'motor', icon: Activity },
  { key: 'cognitive', icon: Brain },
  { key: 'sensory', icon: Ear },
  { key: 'behaviour', icon: HeartHandshake },
] as const

const APP = [
  { key: 'nearby', icon: MapPin },
  { key: 'booking', icon: CalendarCheck },
  { key: 'assistant', icon: MessageCircle },
  { key: 'homework', icon: PencilRuler },
  { key: 'news', icon: Newspaper },
  { key: 'attendance', icon: BookOpen },
] as const

function Grid({ ns, items }: { ns: string; items: typeof AREAS | typeof APP }) {
  const t = useTranslations(ns)

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ key, icon: Icon }) => (
        <article key={key} className={`${CARD} flex gap-4`}>
          <Icon
            className="h-6 w-6 shrink-0 text-[#5b46c8] dark:text-[#a996ff]"
            aria-hidden="true"
          />
          <div>
            <h3 className="font-bold text-gray-900 dark:text-white">{t(`${key}Title`)}</h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{t(`${key}Text`)}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

export function Areas() {
  const t = useTranslations('landing.forParents.areas')

  return (
    <section className="bg-white py-16 dark:bg-gray-900 lg:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading eyebrow={t('eyebrow')} title={t('title')} accent={t('accent')} />
        <Grid ns="landing.forParents.areas" items={AREAS} />
      </div>
    </section>
  )
}

export function InTheApp() {
  const t = useTranslations('landing.forParents.app')

  return (
    <section id="features" className="scroll-mt-20 bg-[#f7f6fd] py-16 dark:bg-gray-950 lg:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Heading eyebrow={t('eyebrow')} title={t('title')} accent={t('accent')} />
        <Grid ns="landing.forParents.app" items={APP} />
        <p className="mt-6 text-center text-sm text-gray-500 dark:text-gray-400">{t('note')}</p>
      </div>
    </section>
  )
}

export function NotADiagnosis() {
  const t = useTranslations('landing.forParents.care')

  return (
    <section className="bg-white px-4 py-12 dark:bg-gray-900 sm:px-6">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 rounded-[2rem] bg-gradient-to-br from-[#ece8ff] to-[#e6f2ef] px-6 py-10 text-center dark:from-gray-800 dark:to-gray-800 sm:flex-row sm:text-left">
        <Image src="/mascot-1.svg" alt="" width={140} height={140} />
        <div>
          <h2 className="text-2xl font-extrabold text-[#1f1a4d] dark:text-white sm:text-3xl">
            {t('title')}
          </h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300">{t('text')}</p>
        </div>
      </div>
    </section>
  )
}

export function GetTheApp() {
  const t = useTranslations('landing.forParents.cta')

  return (
    <section
      id="app"
      className="scroll-mt-20 bg-white px-4 py-10 dark:bg-gray-900 sm:px-6 lg:py-16"
    >
      <div className="mx-auto max-w-4xl rounded-[2rem] bg-gradient-to-br from-[#3a8577] to-[#24554d] px-6 py-12 text-center text-white shadow-xl shadow-[#24554d]/25 sm:px-12">
        <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">
          {t('title')}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-white/85">{t('subtitle')}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <AppStoreButton />
          <GooglePlayButton />
        </div>
      </div>
    </section>
  )
}
