'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowRight, CheckCircle } from 'lucide-react'
import { LandingMarketplaceData } from '@/components/landing/showcaseTypes'
import { OrgProfileMockup } from '@/components/landing/OrgProfileMockup'
import { BookingFlowMockup } from '@/components/landing/BookingFlowMockup'
import { ProgramsSection } from '@/components/landing/ProgramsSection'

// ─── Section ───────────────────────────────────────────────────────────────
export function ProductShowcase({
  marketplace,
  locale,
}: {
  marketplace?: LandingMarketplaceData
  locale: string
}) {
  const t = useTranslations('landing.showcase')
  const featuredCenter =
    marketplace?.orgs.find((org) => org.plan !== 'nuroo') ?? marketplace?.orgs[0]

  return (
    <section className="py-20 lg:py-28 bg-white dark:bg-gray-950">
      <div className="container-custom">
        {/* Block 1: Org profile — copy left, mockup right */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div>
            <span className="inline-block text-xs font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-widest mb-4">
              {t('s1eyebrow')}
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-5 leading-tight">
              {t('s1title')}
            </h2>
            <p className="text-gray-500 dark:text-gray-400 text-lg leading-relaxed mb-6">
              {t('s1subtitle')}
            </p>
            <ul className="space-y-3">
              {(['s1f1', 's1f2', 's1f3', 's1f4'] as const).map((key) => (
                <li
                  key={key}
                  className="flex items-start gap-3 text-sm text-gray-600 dark:text-gray-300"
                >
                  <CheckCircle className="w-4 h-4 text-teal-500 flex-shrink-0 mt-0.5" />
                  {t(key)}
                </li>
              ))}
            </ul>
            <Link
              href={`/${locale}/marketplace?tab=centers`}
              className="mt-7 inline-flex items-center gap-2 rounded-2xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-teal-600/20 transition-all hover:-translate-y-0.5 hover:bg-teal-700"
            >
              Смотреть все центры <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div>
            <OrgProfileMockup
              org={featuredCenter}
              cohorts={marketplace?.cohorts ?? []}
              locale={locale}
            />
          </div>
        </div>

        {/* Block 2: Booking — mockup left, copy right */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center mt-24 lg:mt-32">
          <div className="order-2 lg:order-1">
            <BookingFlowMockup />
          </div>
          <div className="order-1 lg:order-2">
            <span className="inline-block text-xs font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-widest mb-4">
              {t('s2eyebrow')}
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-5 leading-tight">
              {t('s2title')}
            </h2>
            <p className="text-gray-500 dark:text-gray-400 text-lg leading-relaxed mb-6">
              {t('s2subtitle')}
            </p>
            <ul className="space-y-3">
              {(['s2f1', 's2f2', 's2f3', 's2f4'] as const).map((key) => (
                <li
                  key={key}
                  className="flex items-start gap-3 text-sm text-gray-600 dark:text-gray-300"
                >
                  <CheckCircle className="w-4 h-4 text-teal-500 flex-shrink-0 mt-0.5" />
                  {t(key)}
                </li>
              ))}
            </ul>
            <div className="mt-6 p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-100 dark:border-teal-900">
              <p className="text-sm text-teal-700 dark:text-teal-300 font-medium">
                {t('s2tryCta')}
              </p>
            </div>
            <Link
              href={`/${locale}/marketplace?tab=specialists`}
              className="mt-5 inline-flex items-center gap-2 rounded-2xl border border-teal-200 px-5 py-3 text-sm font-semibold text-teal-700 transition-colors hover:border-teal-400 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-300 dark:hover:bg-teal-950/40"
            >
              Смотреть специалистов <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Programs grid */}
        <ProgramsSection t={t} marketplace={marketplace} locale={locale} />
      </div>
    </section>
  )
}
