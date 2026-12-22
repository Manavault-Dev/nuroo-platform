'use client'

import { ArrowRight, Check, MessageCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Analytics } from '@/lib/analytics'
import { SALES_EMAIL, SALES_PHONE_LABEL, salesWhatsAppLink } from '@/lib/contacts'

const POINTS = ['trial', 'noCard', 'help'] as const

/**
 * How a centre starts: try it, or ask us to connect it. No prices here on purpose — they are
 * not decided yet, and a number on the site is a promise.
 */
export function Pricing() {
  const t = useTranslations('landing.connect')

  return (
    <section id="pricing" className="bg-white py-16 dark:bg-gray-900 lg:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="rounded-[2rem] bg-gradient-to-br from-[#3a8577] to-[#24554d] px-6 py-12 text-center text-white shadow-xl shadow-[#24554d]/25 sm:px-12">
          <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t('title')}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-white/85">{t('subtitle')}</p>

          <ul className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-6">
            {POINTS.map((key) => (
              <li key={key} className="flex items-center gap-2 text-sm font-medium">
                <Check className="h-4 w-4 shrink-0 text-[#b7e6dd]" aria-hidden="true" />
                {t(key)}
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/b2b/register"
              onClick={() => Analytics.pricingRegisterCta()}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white px-8 py-3 text-base font-bold text-[#24554d] transition-colors hover:bg-teal-50"
            >
              {t('start')}
              <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </Link>
            <a
              href={salesWhatsAppLink(t('firstMessage'))}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => Analytics.pricingContactCta()}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-full border-2 border-white/70 px-8 py-3 text-base font-bold text-white transition-colors hover:bg-white/10"
            >
              <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              {t('contact')}
            </a>
          </div>
          <p className="mt-4 text-sm text-white/75">
            WhatsApp {SALES_PHONE_LABEL} ·{' '}
            <a href={`mailto:${SALES_EMAIL}`} className="underline hover:text-white">
              {SALES_EMAIL}
            </a>
          </p>
        </div>
      </div>
    </section>
  )
}
