/**
 * A stored moment (ISO, UTC) as the local `YYYY-MM-DDTHH:mm` a date-time field
 * shows and edits. Cutting the ISO string (`iso.slice(0, 16)`) instead shows the
 * UTC clock time as if it were local, so every edit-and-save moved the event by
 * the timezone offset (6 hours in Bishkek).
 */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
