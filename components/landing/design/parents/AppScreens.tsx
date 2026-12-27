import { BookOpen, Newspaper, PencilRuler } from 'lucide-react'
import { clsx } from 'clsx'
import { useTranslations } from 'next-intl'
import { BookingScreen, PhoneGradients } from '../phoneParts'
import { CentreScreen, ChildScreen, MatchScreen, NuriScreen } from '../screens'
import { SectionLine } from '../SectionLine'

const SCREENS = [
  (ids: string) => <ChildScreen ids={ids} />,
  (ids: string) => <MatchScreen ids={ids} />,
  (ids: string) => <CentreScreen ids={ids} />,
  (ids: string) => <BookingScreen ids={ids} height={499} />,
  (ids: string) => <NuriScreen ids={ids} />,
]

const WITH_CENTRE = [
  { key: 'homework', icon: PencilRuler },
  { key: 'news', icon: Newspaper },
  { key: 'attendance', icon: BookOpen },
] as const

/** Block 01: the screens of the app, side by side. */
export function AppScreens() {
  const t = useTranslations('landing.design.family.app')

  return (
    <section id="inside" className="scroll-mt-20 bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <SectionLine label={t('label')} number={1} total={6} />
        <div data-motion="rise" className="mt-10 grid items-end gap-6 lg:grid-cols-[1fr_420px]">
          <h2 className="max-w-[680px] text-balance text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:whitespace-pre-line xl:text-[3.375rem]">
            {t('title')}
          </h2>
          <p className="text-lg leading-relaxed text-[#4b524f]">{t('intro')}</p>
        </div>
      </div>

      {/* three copies go round; with reduced motion there is one, to scroll by hand */}
      <div className="nm-ribbon-wrap mt-8 overflow-hidden py-4 motion-reduce:overflow-x-auto">
        <div className="nm-ribbon flex w-max">
          {[0, 1, 2].map((copy) => (
            <ul
              key={copy}
              aria-hidden={copy > 0 || undefined}
              className={clsx('flex', copy > 0 && 'motion-reduce:hidden')}
            >
              {SCREENS.map((screen, i) => (
                <li key={i} className="w-[264px] shrink-0 pr-6 sm:w-[289px]">
                  <div data-motion="rise" data-delay={i * 40}>
                    <div className="nm-screen">
                      <svg
                        viewBox="-1 -1 241 501"
                        className="h-auto w-full"
                        role="img"
                        aria-label={t(`caption${i + 1}`)}
                      >
                        <defs>
                          <PhoneGradients ids={`inside-${copy}-${i}`} />
                        </defs>
                        {screen(`inside-${copy}-${i}`)}
                      </svg>
                      <p className="mt-3 text-center text-sm text-[#6b736f]">
                        {t(`caption${i + 1}`)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-[1272px] px-6">
        {/* what a centre on Nuroo adds: not on the designer's page, but it is what works today */}
        <div data-motion="rise" className="mt-10 border-t border-[#0f1614]/10 pt-6">
          <p className="text-sm text-[#6b736f]">{t('withCentre')}</p>
          <ul className="mt-4 flex flex-wrap gap-3">
            {WITH_CENTRE.map(({ key, icon: Icon }) => (
              <li
                key={key}
                className="flex items-center gap-3 rounded-full bg-white px-5 py-3 font-semibold"
              >
                <Icon className="h-5 w-5 text-[#35695b]" aria-hidden="true" />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
