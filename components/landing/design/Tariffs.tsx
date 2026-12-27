'use client'

import { Check } from 'lucide-react'
import { clsx } from 'clsx'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Analytics } from '@/lib/analytics'
import { SALES_EMAIL, salesWhatsAppLink } from '@/lib/contacts'
import { SectionLine } from './SectionLine'

/** What a centre pays a month: a base that covers this many children, then a fee for each one more. */
export const CENTRE_PRICE = { baseUsd: 50, includedChildren: 50, extraChildUsd: 1 } as const

const EXAMPLE_CHILDREN = 80

export function centrePriceUsd(children: number): number {
  const extra = Math.max(0, children - CENTRE_PRICE.includedChildren)
  return CENTRE_PRICE.baseUsd + extra * CENTRE_PRICE.extraChildUsd
}

const PLANS = [
  { key: 'solo', dark: false, free: 3, paid: 5 },
  { key: 'centre', dark: true, free: 2, paid: 4 },
] as const

const numbers = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

/** Block 03: the two tariffs. Only the centre's price is decided; a specialist asks us. */
export function Tariffs() {
  const t = useTranslations('landing.design.tariffs')

  const list = (keys: string[], dark: boolean) => (
    <ul className="mt-3">
      {keys.map((key) => (
        <li
          key={key}
          className={clsx(
            'flex gap-3 border-t py-4',
            dark ? 'border-white/10' : 'border-[#0f1614]/10'
          )}
        >
          <Check
            className={clsx('mt-1 h-4 w-4 shrink-0', dark ? 'text-[#8ec7b6]' : 'text-[#35695b]')}
            aria-hidden="true"
          />
          {t(key)}
        </li>
      ))}
    </ul>
  )

  return (
    <section id="pricing" className="scroll-mt-20 bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <SectionLine label={t('label')} number={3} />

        <div data-motion="rise" className="mt-10 grid items-end gap-6 lg:grid-cols-[1fr_420px]">
          <h2 className="max-w-[680px] text-balance text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:whitespace-pre-line xl:text-[3.375rem]">
            {t('title')}
          </h2>
          <p className="text-lg leading-relaxed text-[#4b524f]">{t('intro')}</p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          {PLANS.map(({ key, dark, free, paid }, i) => {
            const muted = dark ? 'text-white/60' : 'text-[#6b736f]'
            return (
              <div key={key} data-motion="rise" data-delay={i * 40}>
                <div
                  className={clsx(
                    'nm-card flex h-full flex-col rounded-[2rem] p-7 sm:p-11',
                    dark ? 'bg-[#0f1614] text-white' : 'bg-white'
                  )}
                >
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[1.75rem] font-bold">{t(`${key}.name`)}</span>
                    <span className={muted}>{t(`${key}.for`)}</span>
                  </p>

                  <div className="mt-7 min-h-[9.5rem]">
                    {key === 'centre' ? (
                      <>
                        <p className="flex items-baseline gap-3">
                          <span
                            data-motion="count"
                            data-prefix="$"
                            data-to={CENTRE_PRICE.baseUsd}
                            className="text-7xl font-bold tabular-nums tracking-tight"
                          >
                            {`$${CENTRE_PRICE.baseUsd}`}
                          </span>
                          <span className={muted}>{t('perMonth')}</span>
                        </p>
                        <p className="mt-3 text-lg">
                          {t('centre.rule', {
                            children: CENTRE_PRICE.includedChildren,
                            extra: CENTRE_PRICE.extraChildUsd,
                          })}
                        </p>
                        <p className={clsx('mt-1 text-sm', muted)}>
                          {t('centre.example', {
                            children: EXAMPLE_CHILDREN,
                            price: centrePriceUsd(EXAMPLE_CHILDREN),
                          })}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-4xl font-bold tracking-tight sm:text-5xl">
                          {t('solo.price')}
                        </p>
                        <a
                          href={salesWhatsAppLink(t('solo.firstMessage'))}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => Analytics.pricingContactCta()}
                          className="mt-3 inline-block text-lg font-semibold text-[#35695b] underline underline-offset-4"
                        >
                          {t('solo.ask')}
                        </a>
                      </>
                    )}
                  </div>

                  <p className={clsx('mt-4 text-sm', muted)}>{t('free')}</p>
                  {list(
                    numbers(free).map((n) => `${key}.free${n}`),
                    dark
                  )}
                  <p className={clsx('mt-6 text-sm', muted)}>{t('paid')}</p>
                  {list(
                    numbers(paid).map((n) => `${key}.paid${n}`),
                    dark
                  )}

                  <div className="mt-auto pt-8">
                    <Link
                      href="/b2b/register"
                      onClick={() => Analytics.pricingRegisterCta()}
                      className={clsx(
                        'nm-btn flex min-h-[52px] items-center justify-center rounded-full px-6 py-3 text-center font-semibold transition-colors',
                        dark
                          ? 'bg-white text-[#0f1614] hover:bg-[#dce7e3]'
                          : 'bg-[#0f1614] text-white hover:bg-[#27332f]'
                      )}
                    >
                      {t('start')}
                    </Link>
                    <p className={clsx('mt-3 text-center text-sm', muted)}>{t('trial')}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <p className="mt-6 text-[#4b524f]">
          {t('network')}{' '}
          <a href={`mailto:${SALES_EMAIL}`} className="font-semibold text-[#0f1614] underline">
            {SALES_EMAIL}
          </a>
        </p>
      </div>
    </section>
  )
}
