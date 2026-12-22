import { afterEach, describe, expect, it, vi } from 'vitest'

import sitemap from '@/app/sitemap'

const urls = async () => (await sitemap()).map((e) => e.url)

describe('sitemap', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('lists every centre of the catalog in every language', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      json: async () => ({ organizations: [{ id: 'a1' }, { id: 'b2' }, { name: 'no id' }] }),
    }))
    const list = await urls()
    for (const locale of ['ru', 'en', 'ky']) {
      expect(list).toContain(`https://usenuroo.com/${locale}/marketplace/a1`)
      expect(list).toContain(`https://usenuroo.com/${locale}/marketplace/b2`)
    }
    expect(list.filter((u) => u.includes('/marketplace/'))).toHaveLength(6)
  })

  it.each([
    ['the backend is down', async () => Promise.reject(new Error('down'))],
    ['the backend answers with an error', async () => ({ ok: false })],
  ])('keeps the ordinary pages when %s', async (_name, fetchImpl) => {
    vi.stubGlobal('fetch', fetchImpl)
    const list = await urls()
    expect(list).toContain('https://usenuroo.com/ru')
    expect(list).toContain('https://usenuroo.com/ru/marketplace')
    expect(list.some((u) => u.includes('/marketplace/'))).toBe(false)
  })
})
