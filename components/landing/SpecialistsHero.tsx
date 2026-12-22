'use client'

import { Check, MessageCircle, Newspaper } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Analytics } from '@/lib/analytics'
import { salesWhatsAppLink } from '@/lib/contacts'

const CARD =
  'rounded-3xl border border-white bg-white p-5 text-left shadow-xl shadow-[#3b2f8f]/10 dark:border-gray-700 dark:bg-gray-800'

const ATTENDANCE = [
  { key: 'came', count: 9, dot: 'bg-emerald-500' },
  { key: 'absent', count: 1, dot: 'bg-rose-500' },
  { key: 'notMarked', count: 2, dot: 'bg-gray-300' },
] as const

const DEBTORS = [
  { key: 'child1', amount: '3 000' },
  { key: 'child2', amount: '4 500' },
] as const

/** The first screen for centres: what they get, and two ways to start. */
export function SpecialistsHero() {
  const t = useTranslations('landing.specialists')

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#dcd3ff] via-[#ece8ff] to-white pb-16 pt-28 dark:from-[#1a1635] dark:via-[#14122a] dark:to-gray-900 md:pt-32 lg:pb-24">
      <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
        <p className="inline-flex items-center gap-2.5 rounded-full bg-white py-2 pl-2 pr-4 text-sm font-semibold text-gray-900 shadow-md shadow-[#3b2f8f]/10 dark:bg-gray-800 dark:text-white">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#2f6f63] text-white">
            <Check className="h-4 w-4" aria-hidden="true" />
          </span>
          {t('badge')}
        </p>

        <h1 className="mt-6 text-balance text-4xl font-extrabold leading-[1.1] tracking-tight text-[#1f1a4d] dark:text-white sm:text-5xl lg:text-7xl">
          {t('titleStart')}{' '}
          <span className="text-[#5b46c8] dark:text-[#a996ff]">{t('titleAccent')}</span>
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-balance text-lg leading-relaxed text-[#48406e] dark:text-gray-300">
          {t('subtitle')}
        </p>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/b2b/register"
            prefetch={false}
            onClick={() => Analytics.landingRegisterCta()}
            className="inline-flex min-h-[56px] items-center justify-center rounded-full bg-gradient-to-br from-[#3a8577] to-[#2a6359] px-9 text-base font-bold text-white shadow-lg shadow-[#2a6359]/30 transition-transform hover:-translate-y-0.5"
          >
            {t('start')}
          </Link>
          <a
            href={salesWhatsAppLink(t('firstMessage'))}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => Analytics.landingWhatsAppCta()}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full border-2 border-[#1f1a4d] px-9 text-base font-bold text-[#1f1a4d] transition-colors hover:bg-white/60 dark:border-gray-300 dark:text-white dark:hover:bg-white/10"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            {t('whatsapp')}
          </a>
        </div>
        <p className="mt-4 text-sm font-medium text-[#6a628f] dark:text-gray-400">{t('terms')}</p>
      </div>

      {/* Stands in for the designer's screens until we have the files. The data is invented. */}
      <figure className="mx-auto mt-12 max-w-5xl px-4 sm:px-6">
        <div className="grid items-center gap-4 md:grid-cols-[1fr_1.2fr_1fr]">
          <div className={`${CARD} md:-rotate-3`}>
            <p className="text-sm font-bold text-gray-900 dark:text-white">{t('attendance')}</p>
            <ul className="mt-3 space-y-2.5">
              {ATTENDANCE.map((row) => (
                <li
                  key={row.key}
                  className="flex items-center gap-2.5 text-sm text-gray-600 dark:text-gray-300"
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${row.dot}`} aria-hidden="true" />
                  <span className="flex-1">{t(row.key)}</span>
                  <span className="font-bold tabular-nums text-gray-900 dark:text-white">
                    {row.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className={`${CARD} z-10 md:py-7`}>
            <p className="text-sm font-bold text-gray-900 dark:text-white">{t('payments')}</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-[#1f1a4d] dark:text-white">
              {t('paid')}
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
              <div className="h-full w-[91%] rounded-full bg-[#3a8577]" />
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-rose-600">
              {t('debts')}
            </p>
            <ul className="mt-2 space-y-2">
              {DEBTORS.map((row) => (
                <li
                  key={row.key}
                  className="flex justify-between rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-gray-800 dark:bg-rose-950/30 dark:text-gray-100"
                >
                  <span>{t(row.key)}</span>
                  <span className="font-bold tabular-nums">{row.amount} сом</span>
                </li>
              ))}
            </ul>
          </div>

          <div className={`${CARD} md:rotate-3`}>
            <p className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
              <Newspaper className="h-4 w-4 text-[#5b46c8]" aria-hidden="true" />
              {t('news')}
            </p>
            <p className="mt-3 rounded-2xl bg-[#f1eeff] px-4 py-3 text-sm leading-relaxed text-gray-800 dark:bg-gray-700 dark:text-gray-100">
              {t('newsText')}
            </p>
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{t('newsSeen')}</p>
          </div>
        </div>
        <figcaption className="mt-5 text-center text-xs text-[#6a628f] dark:text-gray-500">
          {t('example')}
        </figcaption>
      </figure>
    </section>
  )
}
