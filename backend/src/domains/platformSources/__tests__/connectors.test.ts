import { createVerify, generateKeyPairSync } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'

import { fetchWebTraffic } from '../amplitude.js'
import {
  APP_STORE_MAX_DAYS,
  appStoreToken,
  downloadsInReport,
  fetchAppStoreDownloads,
} from '../appStore.js'
import { parseDelimited, parseTable } from '../delimited.js'
import { decodeReport, fetchGooglePlayInstalls, installsInReport, monthsOf } from '../googlePlay.js'
import { fetchSearchTraffic } from '../searchConsole.js'
import { SourceError } from '../sources.types.js'

const res = (body: ConstructorParameters<typeof Response>[0], status = 200) =>
  new Response(body, { status })
const json = (value: unknown, status = 200) => res(JSON.stringify(value), status)
const fetcherOf = (fn: (url: string, init?: RequestInit) => Response | Promise<Response>) =>
  vi.fn(async (url: Parameters<typeof fetch>[0], init?: RequestInit) =>
    fn(String(url), init)
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>

describe('reading tables', () => {
  it('handles quotes, commas inside quotes, doubled quotes, CRLF and a byte-order mark', () => {
    const rows = parseDelimited('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n\r\n1,2', ',')
    expect(rows).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['1', '2'],
    ])
  })

  it('reads tab separated text as objects by header', () => {
    expect(parseTable('Country Code\tUnits\nKG\t3\nUZ\t1', '\t')).toEqual([
      { 'Country Code': 'KG', Units: '3' },
      { 'Country Code': 'UZ', Units: '1' },
    ])
  })
})

describe('App Store', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  const config = { issuerId: 'issuer-1', keyId: 'KEY123', privateKey: pem, vendorNumber: '8800' }
  const tsv = (rows: string[][]) =>
    ['Product Type Identifier\tUnits\tCountry Code\tTitle', ...rows.map((r) => r.join('\t'))].join(
      '\n'
    )

  it('signs a token Apple can verify, valid for fifteen minutes, naming the key and issuer', () => {
    const now = new Date('2026-12-09T06:00:00Z')
    const token = appStoreToken(config, now)
    const [head, body, signature] = token.split('.')

    expect(JSON.parse(Buffer.from(head, 'base64url').toString())).toEqual({
      alg: 'ES256',
      kid: 'KEY123',
      typ: 'JWT',
    })
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString())
    expect(claims).toMatchObject({ iss: 'issuer-1', aud: 'appstoreconnect-v1' })
    expect(claims.exp - claims.iat).toBe(900)
    const valid = createVerify('SHA256')
      .update(`${head}.${body}`)
      .verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))
    expect(valid).toBe(true)
  })

  it('accepts a key pasted into a setting with the line breaks written as \\n', () => {
    const escaped = { ...config, privateKey: pem.replace(/\n/g, '\\n') }
    expect(() => appStoreToken(escaped)).not.toThrow()
  })

  it('counts first-time downloads only, not updates or re-downloads', () => {
    const counts = downloadsInReport(
      tsv([
        ['1', '5', 'KG', 'a'],
        ['1F', '2', 'KG', 'a'],
        ['1T', '1', 'UZ', 'a'],
        ['7', '40', 'KG', 'a'],
        ['3', '9', 'KG', 'a'],
        ['1', '3', 'bad', 'a'],
      ])
    )
    expect(Object.fromEntries(counts)).toEqual({ KG: 7, UZ: 1 })
  })

  it('adds the days up by country, skips today, and treats a missing report as no downloads', async () => {
    const fetcher = fetcherOf((url) => {
      const day = new URL(url).searchParams.get('filter[reportDate]')
      if (day === '2026-12-02') return res(gzipSync(tsv([['1', '4', 'KG', 'a']])))
      if (day === '2026-12-03')
        return res(
          gzipSync(
            tsv([
              ['1', '2', 'KG', 'a'],
              ['1', '1', 'KZ', 'a'],
            ])
          )
        )
      return res(null, 404)
    })

    const out = await fetchAppStoreDownloads(
      config,
      { from: '2026-12-01', to: '2026-12-09' },
      '2026-12-09',
      fetcher,
      new Date('2026-12-09T06:00:00Z')
    )

    expect(out.total).toBe(7)
    expect(out.byCountry).toEqual([
      { name: 'KG', value: 6 },
      { name: 'KZ', value: 1 },
    ])
    expect(out.to).toBe('2026-12-08')
    const days = fetcher.mock.calls.map((c: [string]) =>
      new URL(c[0]).searchParams.get('filter[reportDate]')
    )
    expect(days).not.toContain('2026-12-09')
    expect(fetcher.mock.calls[0][1].headers.Authorization).toMatch(/^Bearer ey/)
    expect(out.note).toMatch(/малым числом/)
  })

  it('reads at most a month of daily reports and says so', async () => {
    const fetcher = fetcherOf(() => res(null, 404))
    const out = await fetchAppStoreDownloads(
      config,
      { from: '2026-01-01', to: '2026-12-08' },
      '2026-12-09',
      fetcher
    )
    expect(fetcher).toHaveBeenCalledTimes(APP_STORE_MAX_DAYS)
    expect(out.from).toBe('2026-11-08')
    expect(out.note).toMatch(/последние 31 дней/)
  })

  it('asks again with the older report version when the newer is refused as a bad request', async () => {
    const versions: string[] = []
    const fetcher = fetcherOf((url) => {
      const v = new URL(url).searchParams.get('filter[version]')!
      versions.push(v)
      return v === '1_1' ? res('bad', 400) : res(gzipSync(tsv([['1', '2', 'KG', 'a']])))
    })
    const out = await fetchAppStoreDownloads(
      config,
      { from: '2026-12-08', to: '2026-12-08' },
      '2026-12-09',
      fetcher
    )
    expect(versions).toEqual(['1_1', '1_0'])
    expect(out.total).toBe(2)
  })

  it('tells the founder what to check when Apple refuses the key', async () => {
    const fetcher = fetcherOf(() => res('no', 403))
    await expect(
      fetchAppStoreDownloads(
        config,
        { from: '2026-12-08', to: '2026-12-08' },
        '2026-12-09',
        fetcher
      )
    ).rejects.toThrow(/Sales and Reports/)
  })
})

describe('Google Play', () => {
  const utf16 = (text: string) =>
    Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')])
  const csv = [
    'Date,Package Name,Country,Daily Device Installs,Daily Device Uninstalls',
    '2026-12-01,kg.nuroo,KG,5,1',
    '2026-12-02,kg.nuroo,KG,3,0',
    '2026-12-02,kg.nuroo,UZ,2,0',
    '2026-12-20,kg.nuroo,KG,9,0',
  ].join('\n')
  const config = { bucket: 'pubsite_prod_rev_123', packageName: 'kg.nuroo' }

  it('reads the UTF-16 files Play Console writes, and plain text too', () => {
    expect(decodeReport(utf16('Date,Country\n2026-12-01,KG'))).toBe('Date,Country\n2026-12-01,KG')
    expect(decodeReport(Buffer.from('a,b'))).toBe('a,b')
  })

  it('names the months a period touches', () => {
    expect(monthsOf({ from: '2026-11-20', to: '2027-01-05' })).toEqual([
      '202611',
      '202612',
      '202701',
    ])
  })

  it('counts installs by country, only for days inside the period', () => {
    const counts = installsInReport(csv, { from: '2026-12-01', to: '2026-12-09' })
    expect(Object.fromEntries(counts)).toEqual({ KG: 8, UZ: 2 })
  })

  it('reads each month file from the bucket with the token, and skips a month that has no file', async () => {
    const fetcher = fetcherOf((url) => (url.includes('202612') ? res(utf16(csv)) : res(null, 404)))

    const out = await fetchGooglePlayInstalls(
      config,
      { from: '2026-11-20', to: '2026-12-09' },
      '2026-12-09',
      'tok',
      fetcher
    )

    expect(out.byCountry).toEqual([
      { name: 'KG', value: 8 },
      { name: 'UZ', value: 2 },
    ])
    expect(out.total).toBe(10)
    const first = String(fetcher.mock.calls[0][0])
    expect(first).toContain('/b/pubsite_prod_rev_123/o/')
    expect(decodeURIComponent(first)).toContain(
      'stats/installs/installs_kg.nuroo_202611_country.csv'
    )
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe('Bearer tok')
  })

  it('says to invite the server account when access is refused', async () => {
    const fetcher = fetcherOf(() => res('no', 403))
    await expect(
      fetchGooglePlayInstalls(
        config,
        { from: '2026-12-01', to: '2026-12-09' },
        '2026-12-09',
        't',
        fetcher
      )
    ).rejects.toThrow(/View app information/)
  })

  it('says to check the names when there is no file at all', async () => {
    const fetcher = fetcherOf(() => res(null, 404))
    await expect(
      fetchGooglePlayInstalls(
        config,
        { from: '2026-12-01', to: '2026-12-09' },
        '2026-12-09',
        't',
        fetcher
      )
    ).rejects.toThrow(/package name and the bucket name/)
  })
})

describe('Amplitude', () => {
  const config = { apiKey: 'K', secretKey: 'S', region: 'us' as const }
  const segmentation = (labels: unknown[], collapsed: number[]) => ({
    data: {
      seriesLabels: labels,
      seriesCollapsed: collapsed.map((value) => [{ setId: '', value }]),
    },
  })

  it('asks for distinct web visitors with the keys as Basic auth, on the right host', async () => {
    const fetcher = fetcherOf(() => json(segmentation([], [0])))
    await fetchWebTraffic(
      { ...config, region: 'eu' },
      { from: '2026-12-01', to: '2026-12-09' },
      fetcher
    )

    const url = new URL(String(fetcher.mock.calls[0][0]))
    expect(url.origin).toBe('https://analytics.eu.amplitude.com')
    expect(url.pathname).toBe('/api/2/events/segmentation')
    expect(url.searchParams.get('m')).toBe('uniques')
    expect(url.searchParams.get('start')).toBe('20261201')
    expect(url.searchParams.get('end')).toBe('20261209')
    expect(JSON.parse(url.searchParams.get('s')!)).toEqual([
      { prop: 'platform', op: 'is', values: ['Web'] },
    ])
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe(
      `Basic ${Buffer.from('K:S').toString('base64')}`
    )
  })

  it('reads visitors, sources, countries and campaigns, merging the same site written two ways', async () => {
    const fetcher = fetcherOf((url) => {
      const e = JSON.parse(new URL(url).searchParams.get('e')!)
      const by = e.group_by?.[0]?.value
      if (!by) return json(segmentation([], [120]))
      if (by === 'initial_referring_domain') {
        return json(
          segmentation(['google.com', 'www.google.com', 'EMPTY', 'instagram.com'], [40, 10, 55, 15])
        )
      }
      if (by === 'country')
        return json(
          segmentation(
            [
              [0, 'Kyrgyzstan'],
              [1, '(none)'],
            ],
            [70, 5]
          )
        )
      return json(segmentation(['newsletter', '(none)'], [6, 100]))
    })

    const out = await fetchWebTraffic(config, { from: '2026-12-01', to: '2026-12-09' }, fetcher)

    expect(out.visitors).toBe(120)
    expect(out.byReferrer).toEqual([
      { name: 'Прямой заход', value: 55 },
      { name: 'google.com', value: 50 },
      { name: 'instagram.com', value: 15 },
    ])
    expect(out.byCountry).toEqual([{ name: 'Kyrgyzstan', value: 70 }])
    expect(out.byCampaign).toEqual([{ name: 'newsletter', value: 6 }])
  })

  it('falls back to the daily numbers when there is no collapsed total', async () => {
    const fetcher = fetcherOf(() =>
      json({ data: { seriesLabels: ['a.com'], series: [[1, 2, 3]] } })
    )
    const out = await fetchWebTraffic(config, { from: '2026-12-01', to: '2026-12-03' }, fetcher)
    expect(out.byReferrer).toEqual([{ name: 'a.com', value: 6 }])
  })

  it('names the keys and the region when refused', async () => {
    const fetcher = fetcherOf(() => res('no', 401))
    const failure = await fetchWebTraffic(
      config,
      { from: '2026-12-01', to: '2026-12-03' },
      fetcher
    ).catch((e) => e)
    expect(failure).toBeInstanceOf(SourceError)
    expect(failure.message).toMatch(/region/)
  })
})

describe('Search Console', () => {
  const rows = (items: Array<[string, number, number, number]>) =>
    json({
      rows: items.map(([k, clicks, impressions, position]) => ({
        keys: [k],
        clicks,
        impressions,
        position,
      })),
    })

  it('asks for the property, three days behind today, with the token', async () => {
    const fetcher = fetcherOf(() => json({ rows: [] }))
    const out = await fetchSearchTraffic(
      'sc-domain:usenuroo.com',
      { from: '2026-12-01', to: '2026-12-09' },
      '2026-12-09',
      'tok',
      fetcher
    )

    expect(out.to).toBe('2026-12-06')
    const [url, init] = fetcher.mock.calls[0]
    expect(String(url)).toContain('/sites/sc-domain%3Ausenuroo.com/searchAnalytics/query')
    expect(init.headers.Authorization).toBe('Bearer tok')
    expect(JSON.parse(init.body)).toMatchObject({ startDate: '2026-12-01', endDate: '2026-12-06' })
  })

  it('gives the totals, the queries, the countries as two letters and the pages', async () => {
    const fetcher = fetcherOf((_url, init) => {
      const body = JSON.parse(String(init?.body))
      const d = body.dimensions?.[0]
      if (!d) return json({ rows: [{ clicks: 30, impressions: 900, position: 12.3 }] })
      if (d === 'query') return rows([['детский центр бишкек', 12, 300, 4.26]])
      if (d === 'country')
        return rows([
          ['kgz', 25, 700, 9],
          ['xyz', 1, 10, 30],
        ])
      return rows([['https://usenuroo.com/', 20, 500, 8]])
    })

    const out = await fetchSearchTraffic(
      'sc-domain:usenuroo.com',
      { from: '2026-12-01', to: '2026-12-05' },
      '2026-12-09',
      't',
      fetcher
    )

    expect(out).toMatchObject({ clicks: 30, impressions: 900 })
    expect(out.queries[0]).toEqual({
      name: 'детский центр бишкек',
      clicks: 12,
      impressions: 300,
      position: 4.3,
    })
    expect(out.countries.map((c) => c.name)).toEqual(['KG', 'XYZ'])
    expect(out.pages[0].name).toBe('https://usenuroo.com/')
  })

  it('says to add the server account as a user when refused', async () => {
    const fetcher = fetcherOf(() => res('no', 403))
    await expect(
      fetchSearchTraffic(
        'sc-domain:x.com',
        { from: '2026-12-01', to: '2026-12-05' },
        '2026-12-09',
        't',
        fetcher
      )
    ).rejects.toThrow(/Add the server's Google account as a user/)
  })
})
