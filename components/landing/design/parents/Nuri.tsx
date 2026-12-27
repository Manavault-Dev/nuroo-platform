import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { PhoneGradients } from '../phoneParts'
import { NuriScreen } from '../screens'
import { SectionLine } from '../SectionLine'

/** Block 06: the assistant. */
export function Nuri() {
  const t = useTranslations('landing.design.family.nuri')

  return (
    <section className="bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <SectionLine label={t('label')} number={6} total={6} />
        <div className="mt-12 grid items-center gap-8 lg:grid-cols-[minmax(0,645px)_1fr] lg:gap-[72px]">
          <div data-motion="side" className="[--from:70px] lg:order-2">
            <h2 className="text-balance text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:whitespace-pre-line">
              {t('title')}
            </h2>
            <p className="mt-6 max-w-[500px] text-lg leading-relaxed text-[#4b524f]">{t('text')}</p>
            <ul className="mt-6">
              {(['point1', 'point2', 'point3'] as const).map((key) => (
                <li key={key} className="flex gap-3 border-t border-[#0f1614]/10 py-4">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#35695b]" aria-hidden="true" />
                  {t(key)}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-[#7c8581]">{t('note')}</p>
          </div>

          <div
            data-motion="side"
            data-delay="40"
            data-range="260"
            className="[--from:-70px] [--tilt:1.5deg]"
          >
            <div data-motion="parallax">
              <svg viewBox="0 0 563 551" className="h-auto w-full" aria-hidden="true">
                <defs>
                  <PhoneGradients ids="nuri" />
                  <clipPath id="nuri-panel">
                    <rect width="563" height="551" rx="32" />
                  </clipPath>
                </defs>
                <rect width="563" height="551" rx="32" fill="#e9ebe8" />
                <g clipPath="url(#nuri-panel)">
                  <g transform="translate(84 46) scale(1.08)">
                    <NuriScreen ids="nuri" />
                  </g>
                  <image href="/mascot-3.svg" x="330" y="300" width="220" height="251" />
                </g>
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
