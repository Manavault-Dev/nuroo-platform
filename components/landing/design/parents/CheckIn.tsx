'use client'

import { Check } from 'lucide-react'
import { clsx } from 'clsx'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Link } from '@/i18n/navigation'
import { SectionLine } from '../SectionLine'

const QUESTIONS = 3

/**
 * Block 02. The card is a taste of the check-in: it counts to three and says where the real one
 * is. It keeps no answers and judges nothing.
 */
export function CheckInBlock() {
  const t = useTranslations('landing.design.family.checkin')
  const [step, setStep] = useState(0)
  const done = step >= QUESTIONS

  return (
    <section id="checkin" className="scroll-mt-20 bg-[#f4f3ef] px-3 py-12 sm:px-6 lg:py-20">
      <div
        data-motion="dark"
        className="[--nm-radius:40px] lg:[--nm-radius:48px] mx-auto max-w-[1392px] rounded-[2.5rem] px-6 py-10 text-white lg:rounded-[3rem] lg:px-[72px] lg:py-14"
        style={{
          background:
            'radial-gradient(70% 90% at 0% 100%, #1d4a3f 0%, transparent 62%), radial-gradient(60% 75% at 100% 0%, #3b301b 0%, transparent 65%), #0f1614',
        }}
      >
        <div className="mx-auto max-w-[1248px]">
          <SectionLine label={t('label')} number={2} total={6} dark />

          <div className="mt-12 grid items-center gap-12 lg:grid-cols-2">
            <div>
              <h2 className="max-w-[520px] text-[2.125rem] font-medium leading-[1.08] tracking-[-0.02em] sm:text-5xl xl:text-[3.5rem]">
                {t('titleStart')}{' '}
                <span className="bg-gradient-to-r from-[#9fd0bf] via-[#b7c39c] to-[#d8a66a] bg-clip-text text-transparent">
                  {t('titleAccent')}
                </span>
              </h2>
              <p className="mt-6 max-w-[460px] text-lg leading-relaxed text-white/65">
                {t('text')}
              </p>
              <ul className="mt-8 space-y-3">
                {(['point1', 'point2', 'point3'] as const).map((key) => (
                  <li key={key} className="flex gap-3 text-white/90">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-[#8ec7b6]" aria-hidden="true" />
                    {t(key)}
                  </li>
                ))}
              </ul>
              <Link
                href="/parents#app"
                prefetch={false}
                className="mt-8 inline-block border-b border-white/40 pb-1 font-semibold hover:border-white"
              >
                {t('link')} →
              </Link>
              <p className="mt-6 text-sm text-white/45">{t('note')}</p>
            </div>

            <div className="mx-auto w-full max-w-[420px] rounded-[1.75rem] bg-white p-7 text-[#0f1614]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-lg font-semibold">{t('cardTitle')}</p>
                  <p className="text-sm text-[#7c8581]">{t('cardNote')}</p>
                </div>
                {!done && (
                  <p className="text-sm text-[#7c8581]">
                    {t('step', { n: step + 1, total: QUESTIONS })}
                  </p>
                )}
              </div>
              <div className="mt-5 grid grid-cols-3 gap-1.5" aria-hidden="true">
                {[0, 1, 2].map((n) => (
                  <span
                    key={n}
                    className={clsx(
                      'h-1 rounded-full',
                      n <= step ? 'bg-[#35695b]' : 'bg-[#e2e2dd]'
                    )}
                  />
                ))}
              </div>

              <div className="min-h-[268px]" aria-live="polite">
                {done ? (
                  <div className="nm-swap">
                    <p className="mt-6 text-xl font-semibold">{t('done')}</p>
                    <p className="mt-3 leading-relaxed text-[#4b524f]">{t('doneText')}</p>
                    <button
                      type="button"
                      onClick={() => setStep(0)}
                      className="mt-6 font-semibold text-[#35695b] underline underline-offset-4"
                    >
                      {t('again')}
                    </button>
                  </div>
                ) : (
                  // a new key replays the entrance; the first question is already there
                  <div key={step} className={step > 0 ? 'nm-swap' : undefined}>
                    <p className="mt-6 text-xl font-semibold leading-snug">{t(`q${step + 1}`)}</p>
                    <div className="mt-5 space-y-2.5">
                      {(['a1', 'a2', 'a3'] as const).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setStep((value) => value + 1)}
                          className="flex min-h-[52px] w-full items-center justify-between rounded-2xl border border-[#e2e2dd] px-4 text-left transition-colors duration-200 hover:border-[#35695b] hover:bg-[#f2f7f5]"
                        >
                          {t(key)}
                          <span
                            className="h-4 w-4 shrink-0 rounded-full border border-[#cfcfc8]"
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
