'use client'

import { MapPin, Phone, Globe, Star, Send } from 'lucide-react'
import { isSafeHttpUrl } from '@/components/marketplace/org/orgPageModel'
import type { OrgCtx } from './useOrgPage'

export function OrgHeader({ ctx }: { ctx: OrgCtx }) {
  const { org, setRequestModal } = ctx

  // The page only shows this block once the organization is loaded.
  if (!org) return null

  return (
    <>
      {/* Org header */}
      <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 -mt-4 mb-6 pt-8 pb-6 px-6 sm:px-8">
        <div className="flex items-start justify-between gap-4 flex-wrap mb-1">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{org.name}</h1>
          <button
            onClick={() => setRequestModal({ branch: null })}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl shadow-md shadow-primary-600/20 text-sm font-semibold transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
            Оставить заявку
          </button>
        </div>

        <div className="flex flex-wrap gap-3 text-sm text-gray-500 dark:text-gray-400 mb-3">
          {(org.city || org.country) && (
            <span className="flex items-center gap-1">
              <MapPin className="w-4 h-4" />
              {[org.city, org.country].filter(Boolean).join(', ')}
            </span>
          )}
          {org.contactPhone && (
            <a
              href={`tel:${org.contactPhone}`}
              className="flex items-center gap-1 hover:text-primary-600"
            >
              <Phone className="w-4 h-4" />
              {org.contactPhone}
            </a>
          )}
          {org.websiteUrl && isSafeHttpUrl(org.websiteUrl) && (
            <a
              href={org.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 hover:text-primary-600"
            >
              <Globe className="w-4 h-4" />
              {org.websiteUrl.replace(/^https?:\/\//, '')}
            </a>
          )}
          {org.averageRating > 0 && (
            <span className="flex items-center gap-1 text-amber-500">
              <Star className="w-4 h-4 fill-amber-500" />
              {org.averageRating.toFixed(1)} ({org.reviewCount})
            </span>
          )}
        </div>

        {org.description && (
          <p className="text-gray-600 dark:text-gray-300 text-sm">{org.description}</p>
        )}

        {org.categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {org.categories.map((cat) => (
              <span
                key={cat}
                className="px-2.5 py-1 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 text-xs font-medium rounded-full"
              >
                {cat}
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
