import { ArrowRight, Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { BookingPhones } from './BookingPhones'
import { SectionLine } from './SectionLine'

const STEPS = [1, 2, 3, 4] as const

/** Block 01: how a parent gets from a question about the child to the centre's calendar. */
export function HowFound() {
  const t = useTranslations('landing.design.found')

  return (
    <section id="start" className="scroll-mt-20 bg-[#f4f3ef] px-3 py-12 sm:px-6 lg:py-20">
      <div
        data-motion="dark"
        className="[--nm-radius:40px] lg:[--nm-radius:48px] mx-auto max-w-[1392px] rounded-[2.5rem] px-6 pb-10 pt-12 text-white sm:px-10 lg:rounded-[3rem] lg:px-[72px] lg:pt-14"
        style={{
          background:
            'radial-gradient(70% 70% at 0% 100%, #1d4a3f 0%, transparent 65%), radial-gradient(65% 80% at 100% 0%, #33291a 0%, transparent 65%), #0f1614',
        }}
      >
        <div className="mx-auto max-w-[1248px]">
          <SectionLine label={t('label')} number={1} dark />

          <div className="mt-10 grid items-center gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-8">
            <div>
              <h2 className="text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl xl:text-[3.5rem]">
                {t('titleStart')}{' '}
                <span className="bg-gradient-to-r from-[#8ec7b6] via-[#b7c39c] to-[#d8a66a] bg-clip-text text-transparent">
                  {t('titleAccent')}
                </span>
              </h2>
              <p className="mt-7 max-w-[480px] text-lg leading-relaxed text-white/60">
                {t('subtitle')}
              </p>
              <ul className="mt-9 space-y-4">
                {(['point1', 'point2', 'point3'] as const).map((key) => (
                  <li key={key} className="flex gap-3 text-white/85">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-[#8ec7b6]" aria-hidden="true" />
                    {t(key)}
                  </li>
                ))}
              </ul>
              <Link
                href="/b2b/register"
                prefetch={false}
                className="mt-9 inline-flex items-center gap-3 border-b border-white/30 pb-1 font-semibold hover:border-white"
              >
                {t('create')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mx-auto w-full max-w-[510px]">
              <BookingPhones />
            </div>
          </div>

          <ol className="mt-12 grid gap-y-6 border-t border-white/15 pt-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((n) => (
              <li
                key={n}
                data-motion="rise"
                data-delay={(n - 1) * 40}
                className="border-white/15 lg:border-l lg:pl-6 lg:first:border-l-0 lg:first:pl-0"
              >
                <p className="text-sm text-[#8ec7b6]">0{n}</p>
                <h3 className="mt-2 text-xl font-semibold">{t(`step${n}Title`)}</h3>
                <p className="mt-1 text-white/65">{t(`step${n}Text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
