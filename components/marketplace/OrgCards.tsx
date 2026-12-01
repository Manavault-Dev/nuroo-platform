'use client'

import Image from 'next/image'
import Link from 'next/link'
import { MapPin, Star, ArrowRight, Building2, User, Wifi } from 'lucide-react'
import { PublicOrg } from '@/components/marketplace/marketplaceTypes'
import { StarRating } from '@/components/marketplace/MarketplaceBits'

// ─── Specialist card (compact, 4-column) ─────────────────────────────────────

export function SpecialistCard({
  org,
  catLabel,
  selected,
  onSelect,
}: {
  org: PublicOrg
  catLabel: (c: string) => string
  selected?: boolean
  onSelect?: () => void
}) {
  return (
    <div
      onClick={onSelect}
      className={`group bg-white dark:bg-gray-900 rounded-3xl border-2 p-5 cursor-pointer hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col items-center text-center ${
        selected
          ? 'border-primary-500 shadow-md shadow-primary-100 dark:shadow-primary-900'
          : 'border-gray-100 dark:border-gray-800 hover:border-primary-200'
      }`}
    >
      <div className="relative w-16 h-16 rounded-2xl bg-primary-50 dark:bg-primary-900/20 overflow-hidden mb-3 flex items-center justify-center shadow-sm">
        {org.logoUrl ? (
          <Image
            src={org.logoUrl}
            alt={org.name}
            fill
            sizes="64px"
            className="object-cover scale-[1.3]"
          />
        ) : (
          <User className="w-8 h-8 text-primary-400" />
        )}
      </div>
      <h3 className="font-semibold text-gray-900 dark:text-white text-sm leading-tight mb-1 group-hover:text-primary-600 transition-colors">
        {org.name}
      </h3>
      {org.specialization && (
        <p className="text-primary-600 text-xs font-medium mb-1">{org.specialization}</p>
      )}
      {org.city && (
        <div className="flex items-center gap-1 text-gray-400 text-xs mb-2">
          {org.isOnline ? <Wifi className="w-3 h-3" /> : <MapPin className="w-3 h-3" />}
          <span>{org.isOnline ? 'Онлайн' : org.city}</span>
        </div>
      )}
      {org.categories.length > 0 && (
        <div className="flex flex-wrap gap-1 justify-center mb-2">
          {org.categories.slice(0, 2).map((cat) => (
            <span
              key={cat}
              className="px-2 py-0.5 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 text-xs rounded-full"
            >
              {catLabel(cat)}
            </span>
          ))}
        </div>
      )}
      {org.averageRating > 0 && (
        <div className="flex items-center gap-1 text-amber-500 text-xs font-semibold">
          <Star className="w-3 h-3 fill-amber-500" />
          {org.averageRating.toFixed(1)}
          <span className="text-gray-400 font-normal">({org.reviewCount})</span>
        </div>
      )}
    </div>
  )
}

export function CenterCard({
  org,
  locale,
  catLabel,
}: {
  org: PublicOrg
  locale: string
  catLabel: (c: string) => string
}) {
  return (
    <Link
      href={`/${locale}/marketplace/${org.id}`}
      className="group bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden hover:shadow-xl hover:-translate-y-1 hover:border-primary-200 transition-all duration-200 flex flex-col"
    >
      {/* Cover */}
      <div className="h-44 relative overflow-hidden bg-gradient-to-br from-primary-100 to-teal-50 dark:from-primary-900/40 dark:to-teal-900/20">
        {org.coverImageUrl && (
          <Image
            src={org.coverImageUrl}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover group-hover:scale-105 transition-transform duration-500"
          />
        )}
        {/* gradient overlay for readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />

        {/* badges */}
        <div className="absolute top-3 left-3 flex gap-2">
          {org.isOnline && (
            <span className="flex items-center gap-1 bg-white/90 dark:bg-gray-900/90 backdrop-blur text-primary-700 text-xs font-semibold px-2.5 py-1 rounded-full shadow-sm">
              <Wifi className="w-3 h-3" /> Онлайн
            </span>
          )}
        </div>

        {/* logo + name at bottom of cover */}
        <div className="absolute bottom-3 left-3 right-3 flex items-end gap-3">
          <div className="w-14 h-14 rounded-2xl bg-white dark:bg-gray-800 shadow-lg overflow-hidden flex items-center justify-center flex-shrink-0 border-2 border-white dark:border-gray-700">
            {org.logoUrl ? (
              <div className="relative w-full h-full">
                <Image
                  src={org.logoUrl}
                  alt={org.name}
                  fill
                  sizes="56px"
                  className="object-cover scale-[1.3]"
                />
              </div>
            ) : (
              <Building2 className="w-7 h-7 text-primary-400" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-white text-base leading-tight drop-shadow group-hover:text-primary-100 transition-colors line-clamp-2">
              {org.name}
            </h3>
            {org.city && (
              <div className="flex items-center gap-1 text-white/80 text-xs mt-0.5">
                <MapPin className="w-3 h-3 flex-shrink-0" />
                <span>
                  {org.isOnline ? 'Онлайн' : [org.city, org.country].filter(Boolean).join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-5 flex flex-col flex-1">
        {/* Categories */}
        {org.categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {org.categories.slice(0, 4).map((cat) => (
              <span
                key={cat}
                className="px-2.5 py-1 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 text-xs font-medium rounded-full"
              >
                {catLabel(cat)}
              </span>
            ))}
            {org.categories.length > 4 && (
              <span className="px-2.5 py-1 bg-gray-100 dark:bg-gray-800 text-gray-500 text-xs font-medium rounded-full">
                +{org.categories.length - 4}
              </span>
            )}
          </div>
        )}

        {/* Description */}
        {org.description && (
          <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed line-clamp-2 mb-3">
            {org.description}
          </p>
        )}

        {/* Footer */}
        <div className="mt-auto pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
          {org.averageRating > 0 ? (
            <StarRating rating={org.averageRating} count={org.reviewCount} />
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 bg-primary-50 dark:bg-primary-900/30 px-2.5 py-1 rounded-full">
              Новый
            </span>
          )}
          <span className="flex items-center gap-1 text-primary-600 dark:text-primary-400 text-sm font-semibold group-hover:gap-2 transition-all">
            Подробнее <ArrowRight className="w-4 h-4" />
          </span>
        </div>
      </div>
    </Link>
  )
}
