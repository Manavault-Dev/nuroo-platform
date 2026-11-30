import type { Firestore } from 'firebase-admin/firestore'

/**
 * Finds marketplace listings that probably describe the same real-world
 * organization as one that is about to be created.
 *
 * Why: the catalog is filled in bulk and parents also create their own
 * organizations. Without a check, "ABC Kids" (imported by us) and "ABC Kids
 * Center" (created by its director a week later) become two pages for one
 * center — and a self-created page would also stop the real owner from
 * claiming the existing one.
 *
 * Only listings that are already public are considered, so this never reveals
 * the name of a private business workspace.
 */

export type SimilarityReason =
  | 'same_phone'
  | 'same_website'
  | 'same_name_address'
  | 'same_name'
  | 'similar_name'

export interface SimilarityInput {
  name: string
  address?: string | null
  contactPhone?: string | null
  whatsappNumber?: string | null
  websiteUrl?: string | null
}

export interface SimilarOrganization {
  orgId: string
  name: string
  city: string | null
  address: string | null
  /** Still has no owner, so the person can ask to manage it instead. */
  claimable: boolean
  /** Created by the same user who is asking. */
  own: boolean
  reasons: SimilarityReason[]
}

const SCORE: Record<SimilarityReason, number> = {
  same_phone: 100,
  same_website: 100,
  same_name_address: 95,
  same_name: 80,
  similar_name: 60,
}

/** Words that say what kind of place it is, not which place it is. */
const GENERIC_WORDS = new Set([
  'центр',
  'центры',
  'детский',
  'детская',
  'детское',
  'детские',
  'студия',
  'школа',
  'клуб',
  'сад',
  'садик',
  'кружок',
  'развития',
  'развивающий',
  'развивающая',
  'center',
  'centre',
  'studio',
  'school',
  'club',
  'kids',
  'kindergarten',
  'nuroo',
])

/** Meaningful lowercase words of a name; falls back to all words if none are left. */
export function nameTokens(value: unknown): string[] {
  if (typeof value !== 'string') return []
  const words = value
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  const meaningful = words.filter((word) => !GENERIC_WORDS.has(word))
  return meaningful.length > 0 ? meaningful : words
}

function lettersAndDigits(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') : ''
}

/** Last 9 digits of a phone number, so +996 555 123 456 and 0555123456 match. */
export function phoneKey(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const digits = value.replace(/\D/g, '')
  return digits.length >= 7 ? digits.slice(-9) : null
}

export function websiteHost(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(
      /^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`
    )
    return url.hostname.toLowerCase().replace(/^www\./, '') || null
  } catch {
    return null
  }
}

function compareNames(a: string[], b: string[]): 'same' | 'similar' | null {
  if (a.length === 0 || b.length === 0) return null
  const setA = new Set(a)
  const setB = new Set(b)
  const shared = [...setA].filter((word) => setB.has(word)).length
  if (shared === 0) return null
  if (setA.size === setB.size && shared === setA.size) return 'same'

  // One name contains all the words of the other ("Умка" / "Умка плюс").
  if (shared === Math.min(setA.size, setB.size)) {
    const shorter = setA.size <= setB.size ? setA : setB
    return [...shorter].some((word) => word.length >= 4) ? 'similar' : null
  }

  const union = setA.size + setB.size - shared
  return shared / union >= 0.75 ? 'similar' : null
}

export async function findSimilarOrganizations(
  db: Firestore,
  input: SimilarityInput,
  uid: string,
  limit = 5
): Promise<SimilarOrganization[]> {
  const inputTokens = nameTokens(input.name)
  const inputName = lettersAndDigits(input.name)
  const inputAddress = lettersAndDigits(input.address)
  const inputPhones = new Set(
    [phoneKey(input.contactPhone), phoneKey(input.whatsappNumber)].filter(
      (value): value is string => value !== null
    )
  )
  const inputHost = websiteHost(input.websiteUrl)

  const snap = await db.collection('organizations').get()
  const matches: Array<SimilarOrganization & { score: number }> = []

  for (const doc of snap.docs) {
    const data = doc.data() as Record<string, unknown>
    if (data.isActive === false) continue
    // Never expose private workspaces: only what the marketplace already shows.
    if (data.isPublicMarketplaceEnabled !== true) continue

    const reasons: SimilarityReason[] = []

    const candidatePhones = [phoneKey(data.contactPhone), phoneKey(data.whatsappNumber)]
    if (candidatePhones.some((key) => key !== null && inputPhones.has(key))) {
      reasons.push('same_phone')
    }

    const candidateHost = websiteHost(data.websiteUrl)
    if (inputHost && candidateHost && inputHost === candidateHost) {
      reasons.push('same_website')
    }

    if (
      inputName &&
      inputAddress &&
      inputName === lettersAndDigits(data.name) &&
      inputAddress === lettersAndDigits(data.address)
    ) {
      reasons.push('same_name_address')
    }

    const relation = compareNames(inputTokens, nameTokens(data.name))
    if (relation === 'same') reasons.push('same_name')
    else if (relation === 'similar') reasons.push('similar_name')

    if (reasons.length === 0) continue

    matches.push({
      orgId: doc.id,
      name: typeof data.name === 'string' ? data.name : '',
      city: typeof data.city === 'string' ? data.city : null,
      address: typeof data.address === 'string' ? data.address : null,
      claimable: data.status === 'unclaimed',
      own: data.createdBy === uid,
      reasons,
      score: Math.max(...reasons.map((reason) => SCORE[reason])),
    })
  }

  return matches
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score: _score, ...match }) => match)
}
