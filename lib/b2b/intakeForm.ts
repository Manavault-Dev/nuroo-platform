/**
 * The child's questionnaire (анкета) as the web editor needs it: which sections and which
 * questions, and how to work out what a specialist changed. A specialist fills it in or
 * corrects it from what the parent told them, so the editor sends only what was touched.
 *
 * Pure: the structure and the "what changed" rules are unit-tested. Labels come from the
 * messages (`b2b.pages.childDetail.intake`), the same words the read-only view uses.
 */
import type { ChildIntakeForm } from './api'

export type FieldKind = 'text' | 'longtext' | 'int' | 'bool' | 'enum' | 'multi'

export interface IntakeField {
  key: keyof ChildIntakeForm & string
  /** key under `intake` in the messages */
  label: string
  kind: FieldKind
  /** option keys (also messages under `intake.options`), for enum and multi */
  options?: readonly string[]
  /** where the option words live: under `intake.options` (default) or as `relationship…` */
  optionsFrom?: 'options' | 'relationship'
  /** limits the server enforces, so the form does not accept what would be refused */
  maxLength?: number
}

export interface IntakeSection {
  id: string
  /** key under `intake` in the messages */
  title: string
  fields: readonly IntakeField[]
}

const text = (key: IntakeField['key'], label: string, maxLength = 200): IntakeField => ({
  key,
  label,
  kind: 'text',
  maxLength,
})
const longtext = (key: IntakeField['key'], label: string, maxLength: number): IntakeField => ({
  key,
  label,
  kind: 'longtext',
  maxLength,
})
const int = (key: IntakeField['key'], label: string): IntakeField => ({ key, label, kind: 'int' })
const bool = (key: IntakeField['key'], label: string): IntakeField => ({ key, label, kind: 'bool' })
const pick = (key: IntakeField['key'], label: string, options: readonly string[]): IntakeField => ({
  key,
  label,
  kind: 'enum',
  options,
})
const multi = (
  key: IntakeField['key'],
  label: string,
  options: readonly string[]
): IntakeField => ({ key, label, kind: 'multi', options })

export const INTAKE_SECTIONS: readonly IntakeSection[] = [
  {
    id: 'general',
    title: 'generalInfo',
    fields: [
      text('childFullName', 'childFullName'),
      text('dateOfBirth', 'dateOfBirth', 30),
      text('ageText', 'ageText', 50),
      text('homeAddress', 'homeAddress', 500),
      text('contactPhone', 'contactPhone', 50),
      {
        ...pick('filledBy', 'filledBy', ['mother', 'father', 'guardian', 'other']),
        optionsFrom: 'relationship',
      },
      text('filledByOther', 'other', 100),
    ],
  },
  {
    id: 'complaints',
    title: 'complaints',
    fields: [
      longtext('mainConcerns', 'mainConcerns', 2000),
      text('firstNoticedAt', 'firstNoticedAt', 500),
      multi('previousSpecialists', 'previousSpecialists', [
        'neurologist',
        'psychiatrist',
        'speech',
        'defectologist',
        'psychologist',
        'aba',
      ]),
      text('previousSpecialistsOther', 'previousSpecialistsOther'),
    ],
  },
  {
    id: 'pregnancy',
    title: 'pregnancy',
    fields: [
      int('motherAgeAtPregnancy', 'motherAgeAtPregnancy'),
      pick('pregnancyNumber', 'pregnancyNumber', ['first', 'second', 'third', 'multiple']),
      bool('pregnancyComplications', 'pregnancyComplications'),
      multi('pregnancyFactors', 'pregnancyFactors', [
        'toxicosis',
        'miscarriage',
        'stress',
        'infections',
        'covid',
        'anemia',
        'pressure',
        'edema',
        'diabetes',
        'hypoxia',
        'antibiotics',
        'hormones',
        'smoking',
        'alcohol',
      ]),
      text('pregnancyFactorsOther', 'otherFactors'),
      text('pregnancyHospitalizations', 'hospitalizations', 500),
      int('gestationWeeks', 'gestationWeeks'),
    ],
  },
  {
    id: 'birth',
    title: 'birth',
    fields: [
      multi('birthTypes', 'birthTypes', ['natural', 'cesarean', 'induced']),
      bool('birthComplications', 'birthComplications'),
      multi('birthFactors', 'birthFactors', [
        'cord',
        'asphyxia',
        'weakness',
        'rapid',
        'prolonged',
        'forceps',
        'trauma',
      ]),
      text('birthFactorsOther', 'otherFactors'),
      text('weightAtBirth', 'weightAtBirth', 20),
      text('heightAtBirth', 'heightAtBirth', 20),
      text('apgarScore', 'apgarScore', 20),
      bool('criedImmediately', 'criedImmediately'),
      bool('neededResuscitation', 'neededResuscitation'),
      bool('inIncubator', 'inIncubator'),
      int('daysInHospital', 'daysInHospital'),
    ],
  },
  {
    id: 'motor',
    title: 'motorDevelopment',
    fields: [
      text('heldHeadAt', 'heldHeadAt', 20),
      text('rolledOverAt', 'rolledOverAt', 20),
      text('satAt', 'satAt', 20),
      text('crawledAt', 'crawledAt', 20),
      text('stoodAt', 'stoodAt', 20),
      text('walkedAt', 'walkedAt', 20),
      bool('toneIssues', 'toneIssues'),
      bool('neurologistBefore3', 'neurologistBefore3'),
    ],
  },
  {
    id: 'speech',
    title: 'speechDevelopment',
    fields: [
      text('cooingAt', 'cooingAt', 20),
      text('babblingAt', 'babblingAt', 20),
      text('firstWordsAt', 'firstWordsAt', 20),
      text('phraseSpeechAt', 'phraseSpeechAt', 20),
      bool('speechRegression', 'speechRegression'),
      pick('understandsSpeech', 'understandsSpeech', ['well', 'partially', 'poorly']),
      bool('usesGestures', 'usesGestures'),
      bool('hasEcholalia', 'hasEcholalia'),
      multi('speechFeatures', 'speechFeatures', [
        'stutter',
        'blurred',
        'nasal',
        'absent',
        'syllables',
        'unclear',
      ]),
    ],
  },
  {
    id: 'social',
    title: 'socialDevelopment',
    fields: [
      pick('eyeContact', 'eyeContact', ['yes', 'rarely', 'no']),
      pick('respondsToName', 'respondsToName', ['yes', 'sometimes', 'no']),
      bool('likedCommunication', 'likedCommunication'),
      bool('playedRoleGames', 'playedRoleGames'),
      multi('behaviorFeatures', 'behaviorFeatures', [
        'tantrums',
        'aggression',
        'selfharm',
        'fears',
        'hyperactive',
        'no_danger',
        'stereotypes',
        'avoidance',
        'sensitivity',
      ]),
      text('behaviorFeaturesOther', 'behaviorFeaturesOther'),
    ],
  },
  {
    id: 'health',
    title: 'health',
    fields: [
      multi('healthConditions', 'healthConditions', [
        'seizures',
        'tbi',
        'surgeries',
        'high_fever',
        'arvi',
        'otitis',
        'allergy',
        'vision',
        'hearing',
        'adenoids',
      ]),
      text('healthConditionsOther', 'other'),
      text('hospitalizations', 'hospitalizations', 500),
      text('longTermMedications', 'longTermMedications', 500),
    ],
  },
  {
    id: 'nutrition',
    title: 'nutritionSleep',
    fields: [
      bool('breastfed', 'breastfed'),
      text('breastfedUntil', 'breastfedUntil', 50),
      bool('feedingDifficulties', 'feedingDifficulties'),
      bool('selectiveEating', 'selectiveEating'),
      bool('sleepDisorders', 'sleepDisorders'),
      text('sleepDisordersDescription', 'sleepDisordersDescription', 500),
    ],
  },
  {
    id: 'family',
    title: 'familyHistory',
    fields: [
      multi('familyConditions', 'familyConditions', [
        'speech_delay',
        'autism',
        'mental',
        'adhd',
        'learning',
        'genetic',
      ]),
      text('familyConditionsOther', 'other'),
      text('familyConditionsWho', 'familyConditionsWho', 500),
    ],
  },
  {
    id: 'institutions',
    title: 'institutions',
    fields: [
      multi('attendedInstitutions', 'attendedInstitutions', [
        'kindergarten',
        'development',
        'correction',
      ]),
      text('adaptationDescription', 'adaptationDescription', 500),
      text('groupDifficulties', 'groupDifficulties', 500),
    ],
  },
  {
    id: 'selfcare',
    title: 'selfCare',
    fields: [
      multi('selfCareSkills', 'selfCareSkills', [
        'eat_alone',
        'spoon',
        'cup',
        'toilet',
        'dress',
        'undress',
        'teeth',
      ]),
    ],
  },
  {
    id: 'additional',
    title: 'additionalInfo',
    fields: [longtext('additionalInfo', 'additionalInfo', 2000)],
  },
]

export const INTAKE_FIELDS: readonly IntakeField[] = INTAKE_SECTIONS.flatMap((s) => s.fields)

/** Every option key the questionnaire stores: the ones worth translating when showing a value. */
export const INTAKE_OPTION_KEYS: ReadonlySet<string> = new Set(
  INTAKE_FIELDS.filter((f) => f.optionsFrom !== 'relationship')
    .flatMap((f) => f.options ?? [])
    .concat('other')
)

export const INFO_SOURCES = ['parent_words', 'documents', 'specialist_observation'] as const
export type InfoSource = (typeof INFO_SOURCES)[number]

// ── What changed ─────────────────────────────────────────────────────────────

export type Draft = Partial<Record<IntakeField['key'], string | number | boolean | string[]>>

/** "Not answered" is the same whether it is missing, empty, or an empty list. */
function normalize(value: unknown): string | number | boolean | string[] | null {
  if (value === undefined || value === null) return null
  if (typeof value === 'string') return value.trim() === '' ? null : value.trim()
  if (Array.isArray(value)) {
    const items = value.map(String).sort()
    return items.length === 0 ? null : items
  }
  return value as string | number | boolean
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(normalize(a)) === JSON.stringify(normalize(b))

/** The form's starting point: what is already in the questionnaire, for the questions it asks. */
export function draftFrom(intake: ChildIntakeForm | null): Draft {
  const draft: Draft = {}
  if (!intake) return draft
  for (const field of INTAKE_FIELDS) {
    const value = intake[field.key]
    if (value !== undefined && value !== null) {
      draft[field.key] = Array.isArray(value) ? [...value] : (value as string | number | boolean)
    }
  }
  return draft
}

/**
 * Only the answers that differ from what is saved. Sending just these means a specialist's
 * save cannot overwrite an answer the parent has just given in the app.
 *
 * An answer cleared on purpose is sent as empty so it can be removed; yes/no answers cannot
 * be taken back to "not answered" (the server has no such value), so they are left alone.
 */
export function patchFrom(
  saved: ChildIntakeForm | null,
  draft: Draft
): Partial<Record<IntakeField['key'], string | number | boolean | string[]>> {
  const patch: Partial<Record<IntakeField['key'], string | number | boolean | string[]>> = {}
  for (const field of INTAKE_FIELDS) {
    const before = saved?.[field.key]
    const now = draft[field.key]
    if (same(before, now)) continue
    if (field.kind === 'bool') {
      if (typeof now === 'boolean') patch[field.key] = now
      continue
    }
    if (field.kind === 'int') {
      if (now === undefined || now === null || now === '') continue
      const n = typeof now === 'number' ? now : Number.parseInt(String(now), 10)
      if (Number.isInteger(n)) patch[field.key] = n
      continue
    }
    if (field.kind === 'multi') {
      patch[field.key] = Array.isArray(now) ? now : []
      continue
    }
    patch[field.key] = typeof now === 'string' ? now : ''
  }
  return patch
}

/** How many answers the form would change. */
export const changeCount = (saved: ChildIntakeForm | null, draft: Draft) =>
  Object.keys(patchFrom(saved, draft)).length

/** Answers over the length the server accepts: the form stops them before they are sent. */
export function overLimit(draft: Draft): IntakeField['key'][] {
  return INTAKE_FIELDS.filter(
    (f) =>
      f.maxLength !== undefined &&
      typeof draft[f.key] === 'string' &&
      (draft[f.key] as string).length > f.maxLength
  ).map((f) => f.key)
}
