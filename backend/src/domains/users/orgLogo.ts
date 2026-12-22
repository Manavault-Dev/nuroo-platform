const isWebUrl = (value: unknown): value is string =>
  typeof value === 'string' && /^https?:\/\//i.test(value.trim())

/**
 * The picture a parent sees next to the centre's news: the brand logo, else the marketplace
 * one. Only a web address is sent: a logo kept inline (data:) can be megabytes, and this list is
 * read on every launch of the app.
 */
export function orgLogoUrl(
  org: { logoUrl?: unknown; branding?: { logo?: unknown } | null } | null
): string | null {
  const branding = org?.branding?.logo
  if (isWebUrl(branding)) return branding.trim()
  if (isWebUrl(org?.logoUrl)) return org.logoUrl.trim()
  return null
}
