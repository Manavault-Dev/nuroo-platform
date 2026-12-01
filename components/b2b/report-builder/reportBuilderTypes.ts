export type Lang = 'ru' | 'en' | 'ky'

export type Step = 'form' | 'preview'

// ─── Templates ───────────────────────────────────────────────────────────────

export type SpecialistType =
  | 'speech_therapist'
  | 'psychologist'
  | 'aba_specialist'
  | 'defectologist'
  | 'ot_specialist'

export interface Section {
  id: string
  options: string[]
}

export type Templates = Record<SpecialistType, Record<Lang, Section[]>>
