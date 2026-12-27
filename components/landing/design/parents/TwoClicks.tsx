import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { SectionLine } from '../SectionLine'
import { BookingDemo } from './BookingDemo'

/** Block 03: booking takes two taps. */
export function TwoClicks() {
  const t = useTranslations('landing.design.family.booking')

  return (
    <section className="bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <SectionLine label={t('label')} number={3} total={6} />
        <div className="mt-12 grid items-center gap-8 lg:grid-cols-[1fr_minmax(0,633px)] lg:gap-[72px]">
          <div data-motion="side" className="[--from:-70px]">
            <h2 className="text-balance text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:whitespace-pre-line">
              {t('title')}
            </h2>
            <p className="mt-6 max-w-[500px] text-lg leading-relaxed text-[#4b524f]">{t('text')}</p>
            <ul className="mt-6">
              {(['point1', 'point2', 'point3', 'point4'] as const).map((key) => (
                <li key={key} className="flex gap-3 border-t border-[#0f1614]/10 py-4">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#35695b]" aria-hidden="true" />
                  {t(key)}
                </li>
              ))}
            </ul>
          </div>
          <div
            data-motion="side"
            data-delay="40"
            data-range="260"
            className="[--from:70px] [--tilt:1.5deg]"
          >
            <div data-motion="parallax">
              <BookingDemo />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
