/**
 * The public marketplace (app and website) offers an event until it is over,
 * not just until it starts. The end is its end date; an event without one is
 * assumed to last a few hours. The cabinet uses the same rule to warn when a
 * published event can no longer be seen by parents.
 *
 * Keep in step with backend/src/domains/events/events.visibility.ts.
 */
export const DEFAULT_EVENT_DURATION_MS = 3 * 60 * 60 * 1000

/** True once the event is over (or its start date cannot be read). */
export function hasEventEnded(
  date: string | null | undefined,
  endDate?: string | null,
  now: number = Date.now()
): boolean {
  if (!date) return false
  const start = new Date(date).getTime()
  if (!Number.isFinite(start)) return false
  const parsedEnd = endDate ? new Date(endDate).getTime() : Number.NaN
  // An end before the start is a typo: fall back to the default length.
  const end =
    Number.isFinite(parsedEnd) && parsedEnd >= start ? parsedEnd : start + DEFAULT_EVENT_DURATION_MS
  return end <= now
}
