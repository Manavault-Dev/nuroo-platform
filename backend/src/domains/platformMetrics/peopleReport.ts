/**
 * Who uses Nuroo as a workbook: every account, every organization, and the summaries by
 * country and device. Numbers stay numbers; text is guarded against being read as a formula.
 * Admin texts are Russian, like the admin pages.
 */
import { utils, write } from 'xlsx'

import { safeText } from '../expenses/financeExport.js'
import type { OrgStage, PeopleReport, PersonRole } from './people.js'

type Cell = string | number | null

export const COUNTRY_NAMES: Record<string, string> = {
  KG: 'Кыргызстан',
  KZ: 'Казахстан',
  UZ: 'Узбекистан',
  RU: 'Россия',
  TJ: 'Таджикистан',
  TM: 'Туркменистан',
  BY: 'Беларусь',
  UA: 'Украина',
  AZ: 'Азербайджан',
  AM: 'Армения',
  GE: 'Грузия',
  TR: 'Турция',
  AE: 'ОАЭ',
  DE: 'Германия',
  US: 'США',
  GB: 'Великобритания',
  CN: 'Китай',
  KR: 'Южная Корея',
  PL: 'Польша',
  CA: 'Канада',
}

/** "Кыргызстан (KG)"; a code we have no name for stays as it is; no code: "не определена". */
export function countryLabel(code: string | null): string {
  if (!code || code === 'unknown') return 'не определена'
  const name = COUNTRY_NAMES[code]
  return name ? `${name} (${code})` : code
}

const ROLE: Record<PersonRole, string> = {
  admin: 'админ платформы',
  staff: 'сотрудник',
  parent: 'родитель',
}
const STAGE: Record<OrgStage, string> = {
  imported: 'карточка из каталога',
  awaiting_claim: 'ждёт подтверждения',
  confirmed: 'подтверждена',
  onboarding: 'начала работу',
  activated: 'активирована',
}
const PROVIDER: Record<string, string> = {
  password: 'email и пароль',
  google: 'Google',
  apple: 'Apple',
  phone: 'телефон',
  other: 'другое',
}
const PLATFORM: Record<string, string> = {
  ios: 'iPhone',
  android: 'Android',
  web: 'сайт',
  other: 'другое',
  unknown: 'не определено',
}
const TEST: Record<string, string> = {
  admin: 'админ',
  blocked: 'заблокирован',
  domain: 'адрес команды или временный',
  demo: 'демо',
  marked: 'отмечен вручную',
  name: '«тест/демо» в названии',
  team_only: 'только аккаунты команды',
}

const text = (value: string | null): string => (value ? safeText(value) : '')
const dayOnly = (iso: string | null): string => (iso ? iso.slice(0, 10) : '')

export const platformLabel = (p: string | null): string => PLATFORM[p ?? 'unknown'] ?? p ?? ''
export const roleLabel = (r: PersonRole): string => ROLE[r]
export const stageLabel = (s: OrgStage): string => STAGE[s]

export function buildPeopleWorkbook(report: PeopleReport): Buffer {
  const workbook = utils.book_new()
  const add = (name: string, rows: Cell[][], widths: number[]) => {
    const sheet = utils.aoa_to_sheet(rows)
    sheet['!cols'] = widths.map((wch) => ({ wch }))
    utils.book_append_sheet(workbook, sheet, name)
  }
  const { summary } = report

  add(
    'Сводка',
    [
      ['Сформирован', summary.generatedAt.slice(0, 16).replace('T', ' ') + ' UTC'],
      [],
      ['Показатель', 'Значение'],
      ['Аккаунтов (без тестовых)', summary.accounts.total],
      ['— родителей', summary.accounts.parents],
      ['— сотрудников', summary.accounts.staff],
      ['Заходили за 30 дней', summary.accounts.active30],
      ['Тестовых аккаунтов (не в цифрах)', summary.accounts.test],
      [],
      ['Организаций (без тестовых)', summary.orgs.total],
      ['— на платном плане', summary.orgs.paid],
      ['Тестовых организаций (не в цифрах)', summary.orgs.test],
      [],
      ['Страна не определена', summary.countryUnknown],
      [
        'Страна известна только у тех, кто заходил в приложение после включения этого учёта; остальные подтянутся, когда зайдут снова.',
      ],
    ],
    [44, 26]
  )

  add(
    'Страны',
    [
      ['Страна', 'Аккаунтов', 'Родителей', 'Сотрудников', 'Заходили за 30 дней'],
      ...summary.byCountry.map((c): Cell[] => [
        countryLabel(c.country),
        c.accounts,
        c.parents,
        c.staff,
        c.active30,
      ]),
    ],
    [26, 12, 12, 14, 20]
  )
  add(
    'Страны организаций',
    [
      ['Страна (как указал центр)', 'Организаций', 'Активированных', 'Платных'],
      ...summary.orgsByCountry.map((c): Cell[] => [
        c.country === 'unknown' ? 'не указана' : text(c.country),
        c.orgs,
        c.activated,
        c.paid,
      ]),
    ],
    [28, 14, 16, 10]
  )
  add(
    'Устройства и вход',
    [
      ['Устройство', 'Аккаунтов'],
      ...summary.byPlatform.map((p): Cell[] => [platformLabel(p.platform), p.accounts]),
      [],
      ['Способ входа', 'Аккаунтов'],
      ...summary.byProvider.map((p): Cell[] => [PROVIDER[p.provider] ?? p.provider, p.accounts]),
    ],
    [26, 12]
  )

  add(
    'Люди',
    [
      [
        'Почта',
        'Роль',
        'Организации',
        'Страна (последний вход)',
        'Все страны',
        'Устройство',
        'Вход через',
        'Регистрация',
        'Последний вход',
        'Заходил за 30 дней',
        'Полезное действие за 30 дней',
        'Есть ребёнок',
        'Заблокирован',
        'Тестовый',
      ],
      ...report.people.map((p): Cell[] => [
        text(p.email),
        ROLE[p.role],
        text(p.orgs.map((o) => o.name).join(', ')),
        p.country ? countryLabel(p.country) : '',
        p.countries.join(', '),
        p.platform ? platformLabel(p.platform) : '',
        PROVIDER[p.provider] ?? p.provider,
        dayOnly(p.createdAt),
        dayOnly(p.lastActiveAt),
        p.active30 ? 'да' : 'нет',
        p.useful30 ? 'да' : 'нет',
        p.hasChild ? 'да' : 'нет',
        p.blocked ? 'да' : 'нет',
        p.test ? (TEST[p.test] ?? p.test) : '',
      ]),
    ],
    [32, 18, 30, 24, 14, 14, 16, 14, 14, 16, 22, 12, 14, 26]
  )

  add(
    'Организации',
    [
      [
        'Название',
        'Страна (как указал центр)',
        'Город',
        'Этап',
        'Платная',
        'Тариф',
        'Создана',
        'Владелец',
        'Сотрудников',
        'Родителей',
        'Детей',
        'Приглашений',
        'Последняя активность',
        'Тестовая',
      ],
      ...report.orgs.map((o): Cell[] => [
        text(o.name),
        text(o.country),
        text(o.city),
        STAGE[o.stage],
        o.paid ? 'да' : 'нет',
        text(o.planId),
        dayOnly(o.createdAt),
        text(o.ownerEmail),
        o.members,
        o.parents,
        o.children,
        o.invitesSent,
        dayOnly(o.lastActiveAt),
        o.test ? (TEST[o.test] ?? o.test) : '',
      ]),
    ],
    [34, 22, 18, 22, 10, 14, 12, 30, 12, 10, 8, 12, 20, 24]
  )

  return write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}
