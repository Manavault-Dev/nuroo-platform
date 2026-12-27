import {
  Building2,
  Check,
  LineChart,
  ClipboardCheck,
  FileSpreadsheet,
  Newspaper,
  User,
  Video,
  Wallet,
} from 'lucide-react'
import { clsx } from 'clsx'
import { useTranslations } from 'next-intl'
import { ChildPicture, RemindersPicture, WeekPicture } from './CabinetVisuals'
import { SectionLine } from './SectionLine'

const ROWS = [
  { key: 'booking', Picture: WeekPicture },
  { key: 'remind', Picture: RemindersPicture },
  { key: 'card', Picture: ChildPicture },
] as const

/** The first four are the designer's; the last four are what centres already use every day. */
const REST = [
  { key: 'groups', icon: User },
  { key: 'online', icon: Video },
  { key: 'load', icon: LineChart },
  { key: 'centre', icon: Building2 },
  { key: 'attendance', icon: ClipboardCheck },
  { key: 'payments', icon: Wallet },
  { key: 'news', icon: Newspaper },
  { key: 'excel', icon: FileSpreadsheet },
] as const

const SHARE = ['Instagram', 'WhatsApp', 'Telegram'] as const

/** Block 02: what a centre gets in its cabinet. */
export function Cabinet() {
  const t = useTranslations('landing.design.cabinet')

  return (
    <section id="features" className="scroll-mt-20 bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <SectionLine label={t('label')} number={2} />

        <div data-motion="rise" className="mt-10 grid items-end gap-6 lg:grid-cols-[1fr_420px]">
          <h2 className="max-w-[680px] text-balance text-[2.125rem] lg:whitespace-pre-line font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl xl:text-[3.375rem]">
            {t('title')}
          </h2>
          <p className="text-lg leading-relaxed text-[#4b524f]">{t('intro')}</p>
        </div>

        <div className="mt-14 space-y-16 lg:mt-24 lg:space-y-28">
          {ROWS.map(({ key, Picture }, i) => (
            <div
              key={key}
              className={clsx(
                'grid items-center gap-8 lg:gap-[72px]',
                i === 1
                  ? 'lg:grid-cols-[minmax(0,645px)_1fr]'
                  : 'lg:grid-cols-[1fr_minmax(0,633px)]'
              )}
            >
              <div
                data-motion="side"
                className={clsx(i === 1 ? '[--from:70px] lg:order-2' : '[--from:-70px]')}
              >
                <p className="flex items-baseline gap-5">
                  <span className="text-7xl font-light leading-none text-[#35695b] lg:text-[5.5rem]">
                    {i + 1}
                  </span>
                  <span className="text-[#7c8581]">{t(`${key}.tag`)}</span>
                </p>
                <h3 className="mt-4 max-w-[460px] text-3xl lg:whitespace-pre-line font-medium leading-[1.08] tracking-[-0.015em] sm:text-4xl xl:text-5xl">
                  {t(`${key}.title`)}
                </h3>
                <p className="mt-6 max-w-[500px] text-lg leading-relaxed text-[#4b524f]">
                  {t(`${key}.text`)}
                </p>
                <ul className="mt-6">
                  {(['point1', 'point2', 'point3'] as const).map((point) => (
                    <li key={point} className="flex gap-3 border-t border-[#0f1614]/10 py-4">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-[#35695b]" aria-hidden="true" />
                      {t(`${key}.${point}`)}
                    </li>
                  ))}
                </ul>
              </div>
              {/* the picture comes to meet the text, a little later, and then drifts */}
              <div
                data-motion="side"
                data-delay="40"
                data-range="260"
                className={clsx('[--tilt:1.5deg]', i === 1 ? '[--from:-70px]' : '[--from:70px]')}
              >
                <div data-motion="parallax">
                  <Picture />
                </div>
              </div>
            </div>
          ))}
        </div>

        <h3
          data-motion="rise"
          className="mt-20 border-b border-[#0f1614]/10 pb-5 text-3xl font-medium tracking-[-0.015em] sm:text-4xl lg:mt-28"
        >
          {t('restTitle')}
        </h3>
        <ul className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {REST.map(({ key, icon: Icon }, i) => (
            <li key={key} data-motion="rise" data-delay={(i % 4) * 40}>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0f1614] text-white">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h4 className="mt-5 text-lg font-semibold">{t(`rest.${key}Title`)}</h4>
              <p className="mt-1 max-w-[240px] text-sm text-[#6b736f]">{t(`rest.${key}Text`)}</p>
            </li>
          ))}
        </ul>

        <div data-motion="rise" className="mt-16 grid gap-5 lg:grid-cols-[1.11fr_1fr]">
          <div className="nm-card rounded-[2rem] bg-[#0f1614] p-8 text-white sm:p-10">
            <p className="text-white/55">{t('promo.label')}</p>
            <h3 className="mt-3 text-balance text-3xl font-bold leading-tight sm:text-[2.5rem]">
              {t('promo.title')}
            </h3>
            <p className="mt-5 text-lg text-white/65">{t('promo.text')}</p>
            <ul className="mt-10 flex flex-wrap gap-2">
              {[...SHARE, t('promo.qr')].map((name) => (
                <li
                  key={name}
                  className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold"
                >
                  {name}
                </li>
              ))}
            </ul>
          </div>

          {/* an example, the numbers are invented */}
          <div className="nm-card flex flex-col justify-between gap-16 rounded-[2rem] bg-white p-8 sm:p-10">
            <p className="flex justify-between gap-4">
              <span className="font-semibold">{t('promo.cardTitle')}</span>
              <span className="text-[#9aa39f]">{t('promo.period')}</span>
            </p>
            <dl className="flex gap-20">
              {[
                ['56', t('promo.views'), ''],
                ['12', t('promo.bookings'), 'text-[#35695b]'],
              ].map(([value, label, colour]) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className="text-sm text-[#7c8581]">{label}</dt>
                  <dd className={clsx('text-6xl font-semibold tracking-tight', colour)}>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  )
}
