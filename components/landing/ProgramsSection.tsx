'use client'

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { LandingMarketplaceData } from '@/components/landing/showcaseTypes'
import { DynamicImage } from '@/components/landing/DynamicImage'

// ─── Programs Carousel ─────────────────────────────────────────────────────
export const PROGRAMS = [
  {
    src: '/prog-school.png',
    name: 'Подготовка к школе',
    age: '5–7 лет',
    days: 'Пн, Ср · 17:00',
    spots: '8 / 10 мест',
    price: '3 500',
  },
  {
    src: '/prog-robotics.png',
    name: 'Робототехника',
    age: '8–12 лет',
    days: 'Чт · Сб 15:00',
    spots: '6 / 12 мест',
    price: '4 000',
  },
  {
    src: '/prog-english.png',
    name: 'Английский язык',
    age: '6–10 лет',
    days: 'Вт, Чт · 16:00',
    spots: '7 / 10 мест',
    price: '3 000',
  },
  {
    src: '/prog-masterclass.png',
    name: 'Мастер-класс по арту',
    age: '24 мая · 12:00',
    days: '',
    spots: 'Осталось 4 места',
    price: '1 800',
  },
]

export function ProgramsSection({
  t,
  marketplace,
  locale,
}: {
  t: (key: string) => string
  marketplace?: LandingMarketplaceData
  locale: string
}) {
  const realItems = [
    ...(marketplace?.cohorts ?? []).slice(0, 3).map((cohort) => ({
      href: `/${locale}/marketplace?tab=programs`,
      src: cohort.coverUrl || '/prog-school.png',
      name: cohort.title,
      age:
        cohort.ageMin != null
          ? cohort.ageMax != null
            ? `${cohort.ageMin}-${cohort.ageMax} лет`
            : `от ${cohort.ageMin} лет`
          : cohort.orgName,
      days: cohort.schedule || '',
      spots: cohort.spotsLeft > 0 ? `${cohort.spotsLeft} мест` : 'Идет набор',
      price: cohort.price === 0 ? 'Бесплатно' : `${cohort.price.toLocaleString('ru-RU')}`,
      priceSuffix: cohort.price === 0 ? '' : ` ${cohort.currency}/мес`,
    })),
    ...(marketplace?.events ?? []).slice(0, 1).map((event) => ({
      href: `/${locale}/marketplace?tab=events`,
      src: event.coverUrl || '/cat-events.png',
      name: event.title,
      age: new Date(event.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }),
      days: event.city || event.location,
      spots: event.spotsLeft > 0 ? `Осталось ${event.spotsLeft}` : 'Регистрация открыта',
      price: event.price === 0 ? 'Бесплатно' : `${event.price.toLocaleString('ru-RU')}`,
      priceSuffix: event.price === 0 ? '' : ` ${event.currency}`,
    })),
  ]
  const items =
    realItems.length > 0
      ? realItems
      : PROGRAMS.map((program) => ({
          ...program,
          href: `/${locale}/marketplace?tab=programs`,
          priceSuffix: ' сом/мес',
        }))

  return (
    <div className="mt-24 lg:mt-32">
      <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-widest">
            {t('s3eyebrow')}
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mt-2 mb-3 leading-tight">
            {t('s3title')}
          </h2>
          <p className="text-gray-500 dark:text-gray-400 text-lg max-w-xl">{t('s3subtitle')}</p>
        </div>
        <Link
          href={`/${locale}/marketplace?tab=programs`}
          className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:border-teal-300 hover:text-teal-700 dark:border-gray-700 dark:text-gray-300"
        >
          Смотреть все <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {items.map((p) => (
          <Link
            key={p.name}
            href={p.href}
            className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden shadow-sm hover:-translate-y-1 hover:shadow-lg transition-all group"
          >
            <div className="relative w-full aspect-video overflow-hidden">
              <DynamicImage
                src={p.src}
                alt={p.name}
                fallback="/prog-school.png"
                className="object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </div>
            <div className="p-3">
              <div className="text-sm font-bold text-gray-900 dark:text-white mb-1 leading-tight">
                {p.name}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                {p.age}
                {p.days ? ` · ${p.days}` : ''}
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className="text-xs text-gray-400">{p.spots}</span>
                <span className="text-xs font-bold text-teal-600">
                  {p.price}
                  {p.priceSuffix}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
