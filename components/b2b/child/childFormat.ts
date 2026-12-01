import { useTranslations } from 'next-intl'
import { type ChildIntakeForm, type Guardian } from '@/lib/b2b/api'

export const INTAKE_OPTION_KEYS = new Set([
  // Specialists
  'neurologist',
  'psychiatrist',
  'speech',
  'defectologist',
  'psychologist',
  'aba',
  // Pregnancy order
  'first',
  'second',
  'third',
  'multiple',
  // Pregnancy / birth factors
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
  // Birth types
  'natural',
  'cesarean',
  'induced',
  // Birth factors
  'cord',
  'asphyxia',
  'weakness',
  'rapid',
  'prolonged',
  'forceps',
  'trauma',
  // Speech understanding
  'well',
  'partially',
  'poorly',
  // Speech features
  'stutter',
  'blurred',
  'nasal',
  'absent',
  'syllables',
  'unclear',
  // Yes/No/Rarely/Sometimes (enum values for eyeContact, respondsToName)
  'yes',
  'no',
  'rarely',
  'sometimes',
  // Behaviour features
  'tantrums',
  'aggression',
  'selfharm',
  'fears',
  'hyperactive',
  'no_danger',
  'stereotypes',
  'avoidance',
  'sensitivity',
  // Health conditions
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
  // Family conditions
  'speech_delay',
  'autism',
  'mental',
  'adhd',
  'learning',
  'genetic',
  // Institutions
  'kindergarten',
  'development',
  'correction',
  // Self-care
  'eat_alone',
  'spoon',
  'cup',
  'toilet',
  'dress',
  'undress',
  'teeth',
  // filledBy (also handled by relationshipLabel, but included for completeness)
  'mother',
  'father',
  'guardian',
  // Generic "other"
  'other',
])

/**
 * Translate a known option key. Free-text values (names, dates, notes, etc.)
 * are returned unchanged because they won't be in INTAKE_OPTION_KEYS.
 */

export function translateOptionKey(key: string, t: ReturnType<typeof useTranslations>): string {
  if (!INTAKE_OPTION_KEYS.has(key)) return key
  return t(`intake.options.${key}` as any)
}

export function formatValue(
  value: string | number | boolean | string[] | null | undefined,
  t: ReturnType<typeof useTranslations>
): string | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value === 'boolean') return value ? t('yes') : t('no')
  if (Array.isArray(value)) {
    return value.map((item) => translateOptionKey(item, t)).join(', ')
  }
  // Single enum strings (eyeContact, understandsSpeech, respondsToName, pregnancyNumber…)
  // are stored as known option keys — translate them; free text passes through unchanged.
  if (typeof value === 'string') {
    return translateOptionKey(value, t)
  }
  return String(value)
}

export function relationshipLabel(
  relationship: Guardian['relationship'] | ChildIntakeForm['filledBy'] | undefined,
  t: ReturnType<typeof useTranslations>,
  other?: string
): string | undefined {
  if (!relationship) return undefined
  if (relationship === 'other') return other || t('relationshipOther')
  return t(`relationship${relationship[0].toUpperCase()}${relationship.slice(1)}`)
}
