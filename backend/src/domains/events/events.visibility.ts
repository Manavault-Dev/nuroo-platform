/**
 * When an event stops being offered to parents.
 *
 * An event stays visible, and open for registration, until it is over — not
 * merely until it starts, so a workshop running from 10:00 to 14:00 can still
 * be found and joined at 11:00. Its end is its `endDate`; an event without a
 * usable end is assumed to last a few hours.
 *
 * Keep the web cabinet's lib/b2b/eventVisibility.ts in step with this: it
 * warns organizers using the same rule.
 */
export const DEFAULT_EVENT_DURATION_MS = 3 * 60 * 60 * 1000

interface EventTimes {
  date: string
  endDate?: string | null
}

/** The moment the event is over, or null when its start is not a valid date. */
export function eventEndMs(event: EventTimes): number | null {
  const start = Date.parse(event.date)
  if (!Number.isFinite(start)) return null
  const end = event.endDate ? Date.parse(event.endDate) : Number.NaN
  // An end before the start is a typo; fall back to the default length.
  if (Number.isFinite(end) && end >= start) return end
  return start + DEFAULT_EVENT_DURATION_MS
}

/** True once the event is over — and for an event whose date cannot be read. */
export function hasEventEnded(event: EventTimes, now: number = Date.now()): boolean {
  const end = eventEndMs(event)
  return end === null || end <= now
}
