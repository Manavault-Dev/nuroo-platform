'use client'

import { clsx } from 'clsx'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { BookingScreen, PhoneGradients } from '../phoneParts'
import { CentreScreen, ChildScreen, MatchScreen } from '../screens'
import { SectionLine } from '../SectionLine'

/** The screen of the app that goes with each step. */
const SCREENS = [
  (ids: string) => <MatchScreen ids={ids} />,
  (ids: string) => <CentreScreen ids={ids} />,
  (ids: string) => <BookingScreen ids={ids} height={499} />,
  (ids: string) => <ChildScreen ids={ids} />,
]

/**
 * Block 05: four steps beside a phone that stays on screen and shows the step being read. With
 * reduced motion it is a plain list of steps, each with its picture.
 */
export function HowItWorks() {
  const t = useTranslations('landing.design.family.how')
  const [active, setActive] = useState(0)
  const items = useRef<(HTMLLIElement | null)[]>([])

  useEffect(() => {
    // the step that crosses the middle of the screen is the one being read
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step))
        })
      },
      { rootMargin: '-50% 0px -50% 0px' }
    )
    items.current.forEach((item) => item && observer.observe(item))
    return () => observer.disconnect()
  }, [])

  return (
    <section id="how" className="scroll-mt-20 bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <SectionLine label={t('label')} number={5} total={6} />
        <div className="mt-10 grid gap-10 motion-safe:lg:grid-cols-2">
          <div>
            <h2 className="text-balance text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:whitespace-pre-line xl:text-[3.375rem]">
              {t('title')}
            </h2>
            <ol className="mt-10 space-y-8 motion-safe:lg:space-y-0 motion-reduce:grid motion-reduce:gap-8 motion-reduce:space-y-0 motion-reduce:sm:grid-cols-2 motion-reduce:lg:grid-cols-4">
              {SCREENS.map((screen, i) => (
                <li
                  key={i}
                  ref={(node) => {
                    items.current[i] = node
                  }}
                  data-step={i}
                  className={clsx(
                    'transition-opacity duration-[400ms] motion-safe:lg:flex motion-safe:lg:min-h-[55vh] motion-safe:lg:flex-col motion-safe:lg:justify-center',
                    active !== i && 'motion-safe:lg:opacity-[0.28]'
                  )}
                >
                  <p className="flex items-baseline gap-4">
                    <span className="text-7xl font-light leading-none text-[#35695b]">{i + 1}</span>
                    <span className="text-[#7c8581]">{t('step', { n: i + 1 })}</span>
                  </p>
                  <h3 className="mt-3 text-xl font-semibold">{t(`title${i + 1}`)}</h3>
                  <p className="mt-2 text-[#4b524f]">{t(`text${i + 1}`)}</p>
                  <svg
                    viewBox="-1 -1 241 501"
                    className="mt-5 hidden h-auto w-44 motion-reduce:block"
                    aria-hidden="true"
                  >
                    <defs>
                      <PhoneGradients ids={`how-step-${i}`} />
                    </defs>
                    {screen(`how-step-${i}`)}
                  </svg>
                </li>
              ))}
            </ol>
          </div>

          <div className="hidden lg:block motion-reduce:hidden">
            <div className="sticky top-28">
              <svg
                viewBox="-90 -10 420 520"
                className="mx-auto h-auto max-h-[calc(100vh-9rem)] w-full max-w-[460px]"
                aria-hidden="true"
              >
                <defs>
                  <PhoneGradients ids="how" />
                </defs>
                <circle cx="120" cy="250" r="205" fill="#e8ebe8" />
                {SCREENS.map((screen, i) => (
                  <g key={i} className="nm-fade" opacity={active === i ? 1 : 0}>
                    {screen('how')}
                  </g>
                ))}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
