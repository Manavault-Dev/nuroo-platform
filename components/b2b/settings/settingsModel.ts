export const SPECIALIZATIONS = [
  'Логопед',
  'ABA-терапист',
  'Психолог',
  'Дефектолог',
  'Эрготерапевт',
  'Нейропсихолог',
  'Специалист по сенсорной интеграции',
  'Поведенческий аналитик (BCBA)',
  'Детский психиатр',
  'Физический терапевт',
  'Специалист по раннему вмешательству',
  'Другое',
]

export const MAX_AVATAR_MB = 5

export const AVATAR_ACCEPT = 'image/jpeg,image/png,image/webp'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SpecialistForm {
  isPublic: boolean
  fullName: string
  specialization: string
  customSpecialization: string
  bio: string
  avatarUrl: string // saved URL from Firestore
  linkedOrgId: string
  linkedOrgName: string
}
