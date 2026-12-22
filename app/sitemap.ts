import type { MetadataRoute } from 'next'
import { getAbsoluteUrl } from '@/lib/seo/site'

const LOCALES = ['ru', 'en', 'ky'] as const

const API_URL = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101').replace(/\/+$/, '')}/v1`

/** Centres come and go: the map is rebuilt at most once an hour. */
export const revalidate = 3600

// Only pages that actually exist under app/[locale]/
const PAGES: Array<{
  path: string
  changeFrequency: MetadataRoute.Sitemap[0]['changeFrequency']
  priority: number
}> = [
  { path: '', changeFrequency: 'weekly', priority: 1.0 },
  { path: '/parents', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/marketplace', changeFrequency: 'daily', priority: 0.95 },
  { path: '/connect', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/help', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/privacy', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/legal/terms', changeFrequency: 'yearly', priority: 0.3 },
]

/**
 * The centres of the public catalog: their pages are what parents look for by name.
 * A backend that does not answer must not take the rest of the map down with it.
 */
async function listedCentreIds(): Promise<string[]> {
  try {
    const res = await fetch(`${API_URL}/api/organizations/public`, { next: { revalidate } })
    if (!res.ok) return []
    const data = (await res.json()) as { organizations?: Array<{ id?: unknown }> }
    return (data.organizations ?? [])
      .map((o) => o.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0)
  } catch {
    return []
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const pages = LOCALES.flatMap((locale) =>
    PAGES.map(({ path, changeFrequency, priority }) => ({
      url: getAbsoluteUrl(`/${locale}${path}`),
      lastModified: now,
      changeFrequency,
      priority,
    }))
  )
  // no lastModified for centres: we do not know it, and a made-up date is worse than none
  const centres = (await listedCentreIds()).flatMap((id) =>
    LOCALES.map((locale) => ({
      url: getAbsoluteUrl(`/${locale}/marketplace/${encodeURIComponent(id)}`),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))
  )
  return [...pages, ...centres]
}
