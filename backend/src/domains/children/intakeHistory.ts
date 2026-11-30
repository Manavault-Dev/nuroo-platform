/**
 * The child's questionnaire (анкета) can be filled in by a parent, or by a specialist from
 * what the parent told them. Either way it is medical information about a child, so every
 * change is kept: who changed which answer, from what to what, and where the information came
 * from. This is the pure part: working out what changed.
 */

/** Where the information a specialist wrote down came from. */
export const INFO_SOURCES = ['parent_words', 'documents', 'specialist_observation'] as const
export type InfoSource = (typeof INFO_SOURCES)[number]

export type FieldValue = string | number | boolean | string[] | null | undefined

export interface FieldChange {
  from: FieldValue
  to: FieldValue
}

/** Fields that describe the save itself, not the child. They are not "changes". */
const META_KEYS = new Set([
  'submitted',
  'infoSource',
  'sourceNote',
  'updatedAt',
  'filledAt',
  'filledByParentUid',
  'completedByStaffUid',
  'lastEditedBy',
  'lastEditedByRole',
  'lastEditedAt',
])

const MAX_TEXT = 500

/** "Not answered" is the same whether it is missing, empty, or an empty list. */
function normalize(value: unknown): FieldValue {
  if (value === undefined || value === null) return null
  if (typeof value === 'string') return value.trim() === '' ? null : value.trim()
  if (Array.isArray(value)) {
    const items = value.map(String).sort()
    return items.length === 0 ? null : items
  }
  return value as FieldValue
}

const same = (a: FieldValue, b: FieldValue) => JSON.stringify(a) === JSON.stringify(b)

const clip = (value: FieldValue): FieldValue =>
  typeof value === 'string' && value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value

/**
 * What the save changes, field by field. Only fields in `after` count (a save sends only
 * what the person touched); a field that ends up the same as before is not a change.
 */
export function diffIntake(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown>
): Record<string, FieldChange> {
  const changes: Record<string, FieldChange> = {}
  for (const [key, value] of Object.entries(after)) {
    if (META_KEYS.has(key) || value === undefined) continue
    const from = normalize(before?.[key])
    const to = normalize(value)
    if (!same(from, to)) changes[key] = { from: clip(from), to: clip(to) }
  }
  return changes
}
