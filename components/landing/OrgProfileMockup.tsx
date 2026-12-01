'use client'

import Link from 'next/link'
import { MapPin, Phone } from 'lucide-react'
import { LandingCohort, LandingOrg } from '@/components/landing/showcaseTypes'
import { DynamicImage } from '@/components/landing/DynamicImage'

export function OrgProfileMockup({
  org,
  cohorts,
  locale,
}: {
  org?: LandingOrg
  cohorts: LandingCohort[]
  locale: string
}) {
  const title = org?.name || 'Детский центр «Развитие»'
  const categories = org?.categories?.slice(0, 2) ?? ['Логопедия', 'Психология']
  const programs =
    cohorts.length > 0
      ? cohorts.slice(0, 2).map((cohort) => ({
          href: `/${locale}/marketplace?tab=programs`,
          src: cohort.coverUrl || '/prog-school.png',
          name: cohort.title,
          schedule: cohort.schedule || cohort.orgName,
          spots: cohort.spotsLeft > 0 ? `${cohort.spotsLeft} мест` : 'Идет набор',
        }))
      : [
          {
            href: `/${locale}/marketplace?tab=programs`,
            src: '/prog-school.png',
            name: 'Подготовка к школе',
            schedule: 'Пн, Ср · 10:00',
            spots: '3 места',
          },
          {
            href: `/${locale}/marketplace?tab=programs`,
            src: '/prog-masterclass.png',
            name: 'Арт-терапия 4–7 лет',
            schedule: 'Вт, Чт · 14:00',
            spots: '7 мест',
          },
        ]

  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden shadow-xl">
      {/* Cover */}
      <div className="relative h-28 bg-teal-600">
        <DynamicImage
          src={org?.coverImageUrl}
          alt={title}
          fallback="/hero-center.png"
          className="object-cover opacity-70"
        />
        {/* Logo */}
        <div className="absolute -bottom-5 left-4 w-12 h-12 rounded-xl bg-white dark:bg-gray-900 border-2 border-white dark:border-gray-800 shadow-md overflow-hidden">
          <DynamicImage
            src={org?.logoUrl}
            alt={title}
            fallback="/hero-center.png"
            className="object-cover"
          />
        </div>
      </div>

      {/* Header */}
      <div className="pt-8 px-4 pb-3">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">{title}</h3>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="text-[10px] text-amber-500">★★★★★</span>
              <span className="text-[10px] text-gray-400">
                {org?.averageRating ? org.averageRating.toFixed(1) : '4.9'} ·{' '}
                {org?.reviewCount || 38} отзывов
              </span>
            </div>
          </div>
          <div className="flex gap-1">
            {categories.map((c) => (
              <span
                key={c}
                className="px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-[9px] font-medium"
              >
                {c}
              </span>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3 mt-2">
          <div className="flex items-center gap-1 text-[10px] text-gray-500">
            <MapPin className="w-3 h-3" />
            {[org?.city, org?.country].filter(Boolean).join(', ') || 'Бишкек, ул. Токтогула'}
          </div>
          <div className="flex items-center gap-1 text-[10px] text-gray-500">
            <Phone className="w-3 h-3" />
            {org?.contactPhone || '+996 700 ...'}
          </div>
        </div>
      </div>

      {/* Programs */}
      <div className="px-4 pb-4">
        <div className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
          Программы и группы
        </div>
        <div className="flex flex-col gap-2">
          {programs.map((p) => (
            <Link
              key={p.name}
              href={p.href}
              className="flex items-center gap-3 p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700"
            >
              <div className="w-9 h-9 rounded-lg flex-shrink-0 overflow-hidden relative">
                <DynamicImage
                  src={p.src}
                  alt={p.name}
                  fallback="/prog-school.png"
                  className="object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-semibold text-gray-800 dark:text-white truncate">
                  {p.name}
                </div>
                <div className="text-[10px] text-gray-400">{p.schedule}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-teal-600 font-medium">{p.spots}</div>
                <div className="text-[9px] text-teal-600 font-semibold mt-0.5">Записаться →</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
