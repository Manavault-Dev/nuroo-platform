'use client'

import { clsx } from 'clsx'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Link } from '@/i18n/navigation'
import { SectionLine } from '../SectionLine'

/** Examples of intakes: the ages decide which filter shows them. */
export const PROGRAMS = [
  { key: 'school', big: '5–7', from: 5, to: 7, style: 'bg-[#0f1614] text-white', accent: '' },
  { key: 'robots', big: '8–12', from: 8, to: 12, style: 'bg-[#dfece7]', accent: 'text-[#35695b]' },
  { key: 'english', big: '6–10', from: 6, to: 10, style: 'bg-[#e8ebe8]', accent: '' },
  { key: 'art', big: '24', from: 4, to: 10, style: 'bg-[#35695b] text-white', accent: '' },
] as const

const AGES = [
  { key: 'all', from: 0, to: 99 },
  { key: 'young', from: 4, to: 7 },
  { key: 'older', from: 8, to: 12 },
] as const

export function programsFor(from: number, to: number) {
  return PROGRAMS.filter((program) => program.from <= to && program.to >= from)
}

/** Block 04: groups and programmes, with a filter by age. */
export function Programs() {
  const t = useTranslations('landing.design.family.programs')
  const [age, setAge] = useState<(typeof AGES)[number]>(AGES[0])

  return (
    <section id="programs" className="scroll-mt-20 bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <SectionLine label={t('label')} number={4} total={6} />
        <div data-motion="rise" className="mt-10 grid items-end gap-6 lg:grid-cols-[1fr_420px]">
          <h2 className="max-w-[680px] text-balance text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:whitespace-pre-line xl:text-[3.375rem]">
            {t('title')}
          </h2>
          <p className="text-lg leading-relaxed text-[#4b524f]">{t('intro')}</p>
        </div>

        <div className="mt-10 flex flex-wrap gap-2">
          {AGES.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={age.key === option.key}
              onClick={() => setAge(option)}
              className={clsx(
                'min-h-[40px] rounded-full border px-4 text-sm font-semibold transition-colors duration-200',
                age.key === option.key
                  ? 'border-[#0f1614] bg-[#0f1614] text-white'
                  : 'border-[#d9d9d3] bg-white'
              )}
            >
              {t(option.key)}
            </button>
          ))}
        </div>

        <div data-motion="rise">
          <ul key={age.key} className="nm-swap mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {programsFor(age.from, age.to).map((program) => (
              <li key={program.key} className={clsx('nm-card rounded-3xl p-6', program.style)}>
                <p className="text-sm opacity-70">
                  {t(program.key === 'art' ? 'master' : 'group')}
                </p>
                <p className={clsx('mt-10 text-6xl font-semibold tracking-tight', program.accent)}>
                  {program.big}
                </p>
                <h3 className="mt-2 text-lg font-semibold">{t(`${program.key}Name`)}</h3>
                <p className="mt-1 flex justify-between gap-3 text-sm">
                  <span>{t(`${program.key}Price`)}</span>
                  <span className="opacity-60">{t(program.key === 'art' ? 'seats' : 'month')}</span>
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-3">
          <Link
            href="/marketplace"
            prefetch={false}
            className="font-semibold underline underline-offset-4"
          >
            {t('more')}
          </Link>
          <p className="text-sm text-[#7c8581]">{t('example')}</p>
        </div>
      </div>
    </section>
  )
}
