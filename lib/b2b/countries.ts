export interface Country {
  code: string
  en: string
  ru: string
  ky: string
}

export const COUNTRIES: Country[] = [
  { code: 'KG', en: 'Kyrgyzstan', ru: 'Кыргызстан', ky: 'Кыргызстан' },
  { code: 'RU', en: 'Russia', ru: 'Россия', ky: 'Россия' },
  { code: 'KZ', en: 'Kazakhstan', ru: 'Казахстан', ky: 'Казакстан' },
  { code: 'UZ', en: 'Uzbekistan', ru: 'Узбекистан', ky: 'Өзбекстан' },
  { code: 'PL', en: 'Poland', ru: 'Польша', ky: 'Польша' },
  { code: 'DE', en: 'Germany', ru: 'Германия', ky: 'Германия' },
  { code: 'US', en: 'USA', ru: 'США', ky: 'АКШ' },
  { code: 'GB', en: 'United Kingdom', ru: 'Великобритания', ky: 'Улуу Британия' },
  { code: 'TR', en: 'Turkey', ru: 'Турция', ky: 'Түркия' },
  { code: 'AE', en: 'UAE', ru: 'ОАЭ', ky: 'БАЭ' },
  { code: 'ONLINE', en: 'Online', ru: 'Онлайн', ky: 'Онлайн' },
]

const RUSSIA = [
  'Moscow Kaliningrad Samara Ulyanovsk Astrakhan Saratov Volgograd Kirov',
  'Yekaterinburg Omsk Novosibirsk Barnaul Tomsk Novokuznetsk Krasnoyarsk Irkutsk Chita',
  'Yakutsk Khandyga Vladivostok Ust-Nera Magadan Sakhalin Srednekolymsk Kamchatka Anadyr',
]
  .join(' ')
  .split(' ')

const US = [
  'New_York Chicago Denver Los_Angeles Phoenix Anchorage Detroit Boise Juneau Sitka Nome',
  'Adak Metlakatla Yakutat Menominee Indianapolis Louisville',
  'Indiana/Indianapolis Kentucky/Louisville',
]
  .join(' ')
  .split(' ')

const ZONE_COUNTRIES: Record<string, string> = {
  'Asia/Bishkek': 'KG',
  'Asia/Tashkent': 'UZ',
  'Asia/Samarkand': 'UZ',
  'Asia/Almaty': 'KZ',
  'Asia/Aqtobe': 'KZ',
  'Asia/Aqtau': 'KZ',
  'Asia/Atyrau': 'KZ',
  'Asia/Oral': 'KZ',
  'Asia/Qostanay': 'KZ',
  'Asia/Qyzylorda': 'KZ',
  'Europe/Warsaw': 'PL',
  'Europe/Berlin': 'DE',
  'Europe/London': 'GB',
  'Europe/Istanbul': 'TR',
  'Asia/Dubai': 'AE',
  'Pacific/Honolulu': 'US',
  ...Object.fromEntries(US.map((city) => [`America/${city}`, 'US'])),
  // Russian cities sit under both "Europe/" and "Asia/"
  ...Object.fromEntries(RUSSIA.flatMap((c) => [`Europe/${c}`, `Asia/${c}`].map((z) => [z, 'RU']))),
}

/** Longer prefixes first: +77 and +76 are Kazakhstan, the rest of +7 is Russia. */
const PHONE_COUNTRIES: [string, string][] = [
  ['+996', 'KG'],
  ['+998', 'UZ'],
  ['+971', 'AE'],
  ['+77', 'KZ'],
  ['+76', 'KZ'],
  ['+48', 'PL'],
  ['+49', 'DE'],
  ['+44', 'GB'],
  ['+90', 'TR'],
  ['+7', 'RU'],
]

/**
 * The country a new account is in, without asking: from the device's time zone, else from
 * the phone number it signed up with. Empty when neither says, rather than a guess.
 */
export function detectCountry(device: { timeZone?: string; phone?: string | null }): string {
  const byZone = ZONE_COUNTRIES[device.timeZone ?? '']
  if (byZone) return byZone
  return PHONE_COUNTRIES.find(([prefix]) => device.phone?.startsWith(prefix))?.[1] ?? ''
}

export interface OrgCategory {
  key: string // stored in DB — never changes
  en: string
  ru: string
  ky: string
}

export const ORG_CATEGORIES: OrgCategory[] = [
  { key: 'ABA', en: 'ABA', ru: 'АВА-терапия', ky: 'АВА-терапия' },
  { key: 'Speech Therapy', en: 'Speech Therapy', ru: 'Логопедия', ky: 'Логопедия' },
  { key: 'Occupational Therapy', en: 'Occupational Therapy', ru: 'Эрготерапия', ky: 'Эрготерапия' },
  { key: 'Psychology', en: 'Psychology', ru: 'Психология', ky: 'Психология' },
  { key: 'Robotics', en: 'Robotics', ru: 'Робототехника', ky: 'Робототехника' },
  { key: 'English', en: 'English', ru: 'Английский язык', ky: 'Англис тили' },
  {
    key: 'School Preparation',
    en: 'School Preparation',
    ru: 'Подготовка к школе',
    ky: 'Мектепке даярдык',
  },
  {
    key: 'Early Intervention',
    en: 'Early Intervention',
    ru: 'Ранняя интервенция',
    ky: 'Эрте интервенция',
  },
  { key: 'Music Therapy', en: 'Music Therapy', ru: 'Музыкальная терапия', ky: 'Музыкалык терапия' },
  {
    key: 'Physical Therapy',
    en: 'Physical Therapy',
    ru: 'Физическая терапия',
    ky: 'Физикалык терапия',
  },
]
