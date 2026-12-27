/**
 * Booking dates and times are the centre's local ones. This says which zone that is.
 *
 * The country the organization registered in decides. Where a country has several zones (or
 * the organization works online only), the zone of the owner's device at sign-up is used.
 */

/** For when nothing says: an organization with neither a known country nor a device zone. */
export const DEFAULT_TIME_ZONE = 'Asia/Bishkek'

/** Keyed by the codes of lib/b2b/countries.ts. */
const ONE_ZONE: Record<string, string> = {
  KG: 'Asia/Bishkek',
  UZ: 'Asia/Tashkent',
  KZ: 'Asia/Almaty',
  PL: 'Europe/Warsaw',
  DE: 'Europe/Berlin',
  GB: 'Europe/London',
  TR: 'Europe/Istanbul',
  AE: 'Asia/Dubai',
}

/** Only a fallback for these: the sign-up device knows better. */
const SEVERAL_ZONES: Record<string, string> = {
  RU: 'Europe/Moscow',
  US: 'America/New_York',
}

/** Older records hold the country's name instead of its code. */
const CODES_BY_NAME: Record<string, string> = {
  kyrgyzstan: 'KG',
  кыргызстан: 'KG',
  киргизия: 'KG',
  uzbekistan: 'UZ',
  узбекистан: 'UZ',
  өзбекстан: 'UZ',
  kazakhstan: 'KZ',
  казахстан: 'KZ',
  казакстан: 'KZ',
  russia: 'RU',
  россия: 'RU',
  poland: 'PL',
  польша: 'PL',
  germany: 'DE',
  германия: 'DE',
  usa: 'US',
  сша: 'US',
  акш: 'US',
  'united kingdom': 'GB',
  великобритания: 'GB',
  'улуу британия': 'GB',
  turkey: 'TR',
  турция: 'TR',
  түркия: 'TR',
  uae: 'AE',
  оаэ: 'AE',
  баэ: 'AE',
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function orgTimeZone(org: { country?: unknown; timeZone?: unknown } | undefined): string {
  const country = typeof org?.country === 'string' ? org.country.trim() : ''
  const code = CODES_BY_NAME[country.toLowerCase()] ?? country.toUpperCase()
  if (ONE_ZONE[code]) return ONE_ZONE[code]
  if (isTimeZone(org?.timeZone)) return org.timeZone
  return SEVERAL_ZONES[code] ?? DEFAULT_TIME_ZONE
}

function wallClock(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(at))
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'))
}

/** The moment 'YYYY-MM-DD' 'HH:MM' happens in that zone, as epoch milliseconds. */
export function localToUtc(date: string, time: string, timeZone: string): number {
  const wall = Date.parse(`${date}T${time}:00Z`)
  const offset = (at: number) => wallClock(at, timeZone) - at
  // the second step settles the hours around a daylight-saving change
  return wall - offset(wall - offset(wall))
}

/** The calendar date ('YYYY-MM-DD') in that zone at a given moment. */
export function localDate(at: number, timeZone: string): string {
  return new Date(wallClock(at, timeZone)).toISOString().slice(0, 10)
}
