import { describe, expect, it } from 'vitest'
import { orgLogoUrl } from '../orgLogo.js'

describe('the picture next to a centre’s news', () => {
  it('is the brand logo when it is a web address', () => {
    expect(
      orgLogoUrl({ logoUrl: 'https://x/market.png', branding: { logo: 'https://x/brand.png' } })
    ).toBe('https://x/brand.png')
  })

  it('falls back to the marketplace logo', () => {
    expect(orgLogoUrl({ logoUrl: ' https://x/market.png ', branding: null })).toBe(
      'https://x/market.png'
    )
    expect(orgLogoUrl({ logoUrl: 'https://x/market.png', branding: { logo: '' } })).toBe(
      'https://x/market.png'
    )
  })

  it('skips a logo kept inline: it can be megabytes in a list read on every launch', () => {
    expect(
      orgLogoUrl({
        logoUrl: 'https://x/market.png',
        branding: { logo: 'data:image/png;base64,AAAA' },
      })
    ).toBe('https://x/market.png')
    expect(orgLogoUrl({ branding: { logo: 'data:image/png;base64,AAAA' } })).toBeNull()
  })

  it('is null when the centre has none, or is unknown', () => {
    expect(orgLogoUrl({})).toBeNull()
    expect(orgLogoUrl(null)).toBeNull()
    expect(orgLogoUrl({ logoUrl: 42 })).toBeNull()
  })
})
