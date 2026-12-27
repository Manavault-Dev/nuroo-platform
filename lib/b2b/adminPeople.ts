import type {
  OrgRow,
  OrgStage,
  PersonRole,
  PersonRow,
  Platform,
} from '@/components/b2b/admin/peopleTypes'

export const ROLE_LABEL: Record<PersonRole, string> = {
  admin: 'Админ платформы',
  staff: 'Сотрудник',
  parent: 'Родитель',
}
export const STAGE_LABEL: Record<OrgStage, string> = {
  imported: 'Карточка из каталога',
  awaiting_claim: 'Ждёт подтверждения',
  confirmed: 'Подтверждена',
  onboarding: 'Начала работу',
  activated: 'Активирована',
}
export const PLATFORM_LABEL: Record<Platform | 'unknown', string> = {
  ios: 'iPhone',
  android: 'Android',
  web: 'Сайт',
  other: 'Другое',
  unknown: 'Не определено',
}

/** The browser's Russian name for Kyrgyzstan is "Киргизия"; here it is written the way people at home write it. */
const OWN_NAMES: Record<string, string> = { KG: 'Кыргызстан' }

/** "Кыргызстан" for "KG"; the code itself when the browser has no name for it. */
export function countryName(code: string | null | undefined): string {
  if (!code || code === 'unknown') return 'Не определена'
  if (OWN_NAMES[code]) return OWN_NAMES[code]
  try {
    return new Intl.DisplayNames(['ru'], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

const norm = (v: string) => v.trim().toLowerCase()

export interface PeopleFilters {
  query: string
  role: 'all' | PersonRole
  /** ISO code, 'unknown' for none seen yet, or 'all' */
  country: string
  platform: 'all' | Platform | 'unknown'
  activeOnly: boolean
  showTest: boolean
}
export const NO_PEOPLE_FILTER: PeopleFilters = {
  query: '',
  role: 'all',
  country: 'all',
  platform: 'all',
  activeOnly: false,
  showTest: false,
}

export function filterPeople(rows: PersonRow[], f: PeopleFilters): PersonRow[] {
  const q = norm(f.query)
  return rows.filter((p) => {
    if (!f.showTest && p.test) return false
    if (f.role !== 'all' && p.role !== f.role) return false
    if (f.country !== 'all' && (p.country ?? 'unknown') !== f.country) return false
    if (f.platform !== 'all' && (p.platform ?? 'unknown') !== f.platform) return false
    if (f.activeOnly && !p.active30) return false
    if (!q) return true
    return (
      p.email.toLowerCase().includes(q) ||
      p.uid.toLowerCase() === q ||
      p.orgs.some((o) => o.name.toLowerCase().includes(q))
    )
  })
}

export interface OrgFilters {
  query: string
  stage: 'all' | OrgStage
  /** the country the centre wrote, compared without case; 'unknown' for none; or 'all' */
  country: string
  payment: 'all' | 'paid' | 'free'
  showTest: boolean
}
export const NO_ORG_FILTER: OrgFilters = {
  query: '',
  stage: 'all',
  country: 'all',
  payment: 'all',
  showTest: false,
}

export function filterOrgs(rows: OrgRow[], f: OrgFilters): OrgRow[] {
  const q = norm(f.query)
  return rows.filter((o) => {
    if (!f.showTest && o.test) return false
    if (f.stage !== 'all' && o.stage !== f.stage) return false
    if (f.country !== 'all' && (norm(o.country ?? '') || 'unknown') !== norm(f.country))
      return false
    if (f.payment === 'paid' && !o.paid) return false
    if (f.payment === 'free' && o.paid) return false
    if (!q) return true
    return (
      o.name.toLowerCase().includes(q) ||
      (o.city ?? '').toLowerCase().includes(q) ||
      (o.ownerEmail ?? '').toLowerCase().includes(q)
    )
  })
}

/** The countries present in the rows, most accounts first: for a filter's choices. */
export function countryChoices(codes: (string | null)[]): { code: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const c of codes) counts.set(c ?? 'unknown', (counts.get(c ?? 'unknown') ?? 0) + 1)
  return [...counts.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort(
      (a, b) =>
        Number(a.code === 'unknown') - Number(b.code === 'unknown') ||
        b.count - a.count ||
        a.code.localeCompare(b.code)
    )
}
