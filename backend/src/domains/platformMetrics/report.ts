/**
 * The founder's report for a period as one workbook: a summary to paste into an investor
 * update, who is who (the funnels of organizations and parents, with what each step means),
 * then the weeks, the days, the money by month, every payment, and retention.
 * Numbers stay numbers so the spreadsheet can add them up; text is guarded against being
 * read as a formula.
 */
import { utils, write } from 'xlsx'

import { safeText } from '../expenses/financeExport.js'
import type { ExportLang } from '../payments/invoiceReport.js'
import { RETENTION_WEEKS, type MetricsReport, type Provider } from './metrics.js'
import type { RevenueMethod, RevenueReport } from './revenue.js'

type Cell = string | number | null

const T = {
  ru: {
    sheets: {
      summary: 'Сводка',
      segments: 'Воронки',
      weeks: 'По неделям',
      days: 'По дням',
      months: 'Доход по месяцам',
      payments: 'Поступления',
      retention: 'Удержание',
    },
    period: 'Период',
    previous: 'Прошлый период',
    generated: 'Сформирован',
    metric: 'Показатель',
    value: 'Значение',
    previousValue: 'Прошлый период',
    change: 'Изменение, %',
    users: 'Всего аккаунтов',
    parents: 'Родителей',
    staff: 'Сотрудников организаций',
    orgs: 'Организаций',
    paidOrgs: 'Организаций на платном плане',
    childrenInOrgs: 'Детей в организациях (без демо)',
    signups: 'Регистраций за период',
    signupsParents: '— родителей',
    signupsStaff: '— сотрудников',
    newOrgs: 'Новых организаций',
    activeParents: 'Активных родителей за период',
    activeStaff: 'Активных сотрудников за период',
    weekActiveParents: 'Активных родителей',
    weekActiveStaff: 'Активных сотрудников',
    avgDaily: 'Активных родителей в среднем за день',
    dau: 'Активны сегодня (DAU)',
    wau: 'Активны за 7 дней (WAU)',
    mau: 'Активны за 30 дней (MAU)',
    stickiness: 'DAU / MAU, %',
    openedDay: 'Заходили за сутки',
    openedWeek: 'Заходили за 7 дней',
    openedMonth: 'Заходили за 30 дней',
    activeNote:
      'Активный — совершил полезное действие: выполнил задание с ребёнком, ответил центру, спросил ассистента, записался; сотрудник — добавил ребёнка, заметку, задание, пост, посещаемость, оплату, пригласил семью. Просто открыть приложение не считается — это строки «Заходили». Тестовые аккаунты и организации не учитываются нигде.',
    segment: 'Этап',
    count: 'Сколько',
    meaning: 'Что значит',
    orgFunnel: 'Организации',
    parentFunnel: 'Родители',
    test: 'Тестовое (не в цифрах)',
    seg: {
      imported: ['Импортированные публичные карточки', 'Карточка в каталоге, владелец не заявился'],
      awaitingClaim: ['Ждут подтверждения', 'Владелец заявился, заявка на проверке'],
      confirmed: ['Подтверждённые', 'Есть владелец: зарегистрировался сам или заявку одобрили'],
      onboarding: [
        'Начали onboarding',
        'Подтверждённые, которые добавили реального ребёнка, пригласили семью или коллегу',
      ],
      activated: [
        'Активированные',
        'Начали onboarding, и хотя бы один реальный родитель привязан к реальному ребёнку',
      ],
      paid: ['Платные', 'Подписка оплачена и не истекла (считается отдельно от этапов)'],
      orgTest: ['Тестовые', 'Отмечены вручную, «тест/демо» в названии или только аккаунты команды'],
      parentsTotal: ['Всего родителей', 'Аккаунты, которые не сотрудники организаций'],
      withoutChild: ['Без ребёнка', 'Не заполнили профиль ребёнка и не привязаны центром'],
      withChild: ['С ребёнком', 'Заполнили профиль ребёнка или привязаны центром'],
      connected: [
        'Подключены к реальному центру',
        'Привязаны к ребёнку в активированной организации',
      ],
      parentTest: [
        'Тестовые аккаунты команды',
        'Админы, адреса команды и одноразовые, демо-данные, заблокированные, отмеченные вручную',
      ],
    },
    received: 'Получено',
    allTime: 'Получено за всё время',
    mrr: 'MRR (текущий месяц)',
    arr: 'ARR',
    payingOrgs: 'Платящих организаций',
    arpa: 'Средний доход с организации в месяц',
    signedUpWith: 'Способ регистрации',
    providers: {
      password: 'Email и пароль',
      google: 'Google',
      apple: 'Apple',
      phone: 'Телефон',
      other: 'Другое',
    } satisfies Record<Provider, string>,
    week: 'Неделя (с понедельника)',
    day: 'День',
    month: 'Месяц',
    currency: 'Валюта',
    recognized: 'Доход месяца (MRR)',
    newParents: 'Новых родителей',
    newStaff: 'Новых сотрудников',
    weekSignups: 'Регистраций',
    weekGrowth: 'Рост к прошлой неделе, %',
    date: 'Дата',
    payer: 'Организация или плательщик',
    amount: 'Сумма',
    method: 'Способ',
    from: 'Оплачено с месяца',
    months: 'Месяцев',
    source: 'Источник',
    note: 'Комментарий',
    sources: { manual: 'Вручную', finik: 'Finik' },
    methods: {
      bank_transfer: 'Банковский перевод',
      cash: 'Наличные',
      card: 'Карта',
      stripe: 'Stripe',
      finik: 'Finik',
      other: 'Другое',
    } satisfies Record<RevenueMethod, string>,
    cohort: 'Неделя регистрации',
    cohortSize: 'Родителей',
    weekN: (n: number) => `Неделя ${n}, %`,
    retentionNote:
      'Доля родителей, которые совершили полезное действие в эту неделю после регистрации.',
  },
  en: {
    sheets: {
      summary: 'Summary',
      segments: 'Funnels',
      weeks: 'Weeks',
      days: 'Days',
      months: 'Revenue by month',
      payments: 'Payments',
      retention: 'Retention',
    },
    period: 'Period',
    previous: 'Previous period',
    generated: 'Generated',
    metric: 'Metric',
    value: 'Value',
    previousValue: 'Previous period',
    change: 'Change, %',
    users: 'Accounts',
    parents: 'Parents',
    staff: 'Organization staff',
    orgs: 'Organizations',
    paidOrgs: 'Organizations on a paid plan',
    childrenInOrgs: 'Children in organizations (no demo)',
    signups: 'Sign-ups in the period',
    signupsParents: '— parents',
    signupsStaff: '— staff',
    newOrgs: 'New organizations',
    activeParents: 'Active parents in the period',
    activeStaff: 'Active staff in the period',
    weekActiveParents: 'Active parents',
    weekActiveStaff: 'Active staff',
    avgDaily: 'Active parents per day, average',
    dau: 'Active today (DAU)',
    wau: 'Active in the last 7 days (WAU)',
    mau: 'Active in the last 30 days (MAU)',
    stickiness: 'DAU / MAU, %',
    openedDay: 'Opened in the last day',
    openedWeek: 'Opened in the last 7 days',
    openedMonth: 'Opened in the last 30 days',
    activeNote:
      'Active means a useful action: a parent did a task with the child, answered the centre, asked the assistant, booked; staff added a child, a note, a task, a post, attendance, a payment, invited a family. Only opening the app does not count — see the "Opened" rows. Test accounts and organizations are left out everywhere.',
    segment: 'Stage',
    count: 'Count',
    meaning: 'Means',
    orgFunnel: 'Organizations',
    parentFunnel: 'Parents',
    test: 'Test (not in the numbers)',
    seg: {
      imported: ['Imported public cards', 'A catalogue card nobody has claimed'],
      awaitingClaim: ['Awaiting confirmation', 'An owner has claimed it, the claim is in review'],
      confirmed: ['Confirmed', 'Has an owner: signed up themselves or the claim was approved'],
      onboarding: [
        'Started onboarding',
        'Confirmed, and added a real child, invited a family or a colleague',
      ],
      activated: [
        'Activated',
        'Started onboarding, and at least one real parent is linked to a real child',
      ],
      paid: ['Paid', 'The subscription is paid and has not run out (apart from the stages)'],
      orgTest: ['Test', 'Marked by hand, "test/demo" in the name, or only team accounts'],
      parentsTotal: ['All parents', 'Accounts that are not organization staff'],
      withoutChild: ['Without a child', 'No child profile and not linked by a centre'],
      withChild: ['With a child', 'Filled in a child profile or linked by a centre'],
      connected: ['Connected to a real centre', 'Linked to a child in an activated organization'],
      parentTest: [
        'Team test accounts',
        'Admins, team and throwaway addresses, demo data, blocked, marked by hand',
      ],
    },
    received: 'Received',
    allTime: 'Received, all time',
    mrr: 'MRR (this month)',
    arr: 'ARR',
    payingOrgs: 'Paying organizations',
    arpa: 'Average revenue per organization per month',
    signedUpWith: 'Signed up with',
    providers: {
      password: 'Email and password',
      google: 'Google',
      apple: 'Apple',
      phone: 'Phone',
      other: 'Other',
    } satisfies Record<Provider, string>,
    week: 'Week (from Monday)',
    day: 'Day',
    month: 'Month',
    currency: 'Currency',
    recognized: 'Month revenue (MRR)',
    newParents: 'New parents',
    newStaff: 'New staff',
    weekSignups: 'Sign-ups',
    weekGrowth: 'Growth on the previous week, %',
    date: 'Date',
    payer: 'Organization or payer',
    amount: 'Amount',
    method: 'Method',
    from: 'Pays from month',
    months: 'Months',
    source: 'Source',
    note: 'Comment',
    sources: { manual: 'By hand', finik: 'Finik' },
    methods: {
      bank_transfer: 'Bank transfer',
      cash: 'Cash',
      card: 'Card',
      stripe: 'Stripe',
      finik: 'Finik',
      other: 'Other',
    } satisfies Record<RevenueMethod, string>,
    cohort: 'Sign-up week',
    cohortSize: 'Parents',
    weekN: (n: number) => `Week ${n}, %`,
    retentionNote: 'Share of parents with a useful action in that week after signing up.',
  },
}

const text = (value: string): string => safeText(value)

export function buildMetricsWorkbook(
  metrics: MetricsReport,
  revenue: RevenueReport,
  lang: ExportLang
): Buffer {
  const L = T[lang]
  const workbook = utils.book_new()
  const add = (name: string, rows: Cell[][], widths: number[]) => {
    const sheet = utils.aoa_to_sheet(rows)
    sheet['!cols'] = widths.map((wch) => ({ wch }))
    utils.book_append_sheet(workbook, sheet, name)
  }
  const { range, previous } = metrics
  const line = (label: string, value: Cell, prev: Cell = null, change: Cell = null): Cell[] => [
    label,
    value,
    prev,
    change,
  ]

  const summary: Cell[][] = [
    [L.period, `${range.from} — ${range.to}`],
    [L.previous, `${previous.from} — ${previous.to}`],
    [L.generated, metrics.generatedAt.slice(0, 16).replace('T', ' ') + ' UTC'],
    [],
    [L.metric, L.value, L.previousValue, L.change],
    line(
      L.signups,
      metrics.signups.total,
      metrics.signups.previousTotal,
      metrics.signups.growthPct
    ),
    line(L.signupsParents, metrics.signups.parents),
    line(L.signupsStaff, metrics.signups.staff),
    line(L.newOrgs, metrics.newOrgs.count, metrics.newOrgs.previous, metrics.newOrgs.growthPct),
    line(
      L.activeParents,
      metrics.activeParents.count,
      metrics.activeParents.previous,
      metrics.activeParents.growthPct
    ),
    line(L.avgDaily, metrics.activeParents.avgDaily),
    line(
      L.activeStaff,
      metrics.activeStaff.count,
      metrics.activeStaff.previous,
      metrics.activeStaff.growthPct
    ),
    [],
    line(L.dau, metrics.activeNow.dau),
    line(L.wau, metrics.activeNow.wau),
    line(L.mau, metrics.activeNow.mau),
    line(L.stickiness, metrics.activeNow.stickinessPct),
    line(L.openedDay, metrics.openedNow.dau),
    line(L.openedWeek, metrics.openedNow.wau),
    line(L.openedMonth, metrics.openedNow.mau),
    [],
    line(L.users, metrics.totals.users),
    line(L.parents, metrics.totals.parents),
    line(L.staff, metrics.totals.staff),
    line(L.orgs, metrics.totals.orgs),
    line(L.paidOrgs, metrics.totals.paidOrgs),
    line(L.childrenInOrgs, metrics.totals.childrenInOrgs),
  ]
  for (const t of revenue.totals) {
    summary.push(
      [],
      line(`${L.received}, ${t.currency}`, t.received, t.previousReceived, t.growthPct),
      line(`${L.allTime}, ${t.currency}`, t.allTime),
      line(`${L.mrr}, ${t.currency}`, t.mrr),
      line(`${L.arr}, ${t.currency}`, t.arr),
      line(`${L.payingOrgs}, ${t.currency}`, t.payingOrgs),
      line(`${L.arpa}, ${t.currency}`, t.arpa)
    )
  }
  summary.push([], [L.activeNote])
  summary.push([], [L.signedUpWith, L.value])
  for (const [provider, count] of Object.entries(metrics.signups.byProvider)) {
    summary.push([L.providers[provider as Provider], count])
  }
  add(L.sheets.summary, summary, [44, 22, 18, 14])

  const { orgs, parents } = metrics.segments
  const stage = ([label, meaning]: string[], count: number): Cell[] => [label, count, meaning]
  add(
    L.sheets.segments,
    [
      [L.orgFunnel, L.count, L.meaning],
      stage(L.seg.imported, orgs.imported),
      stage(L.seg.awaitingClaim, orgs.awaitingClaim),
      stage(L.seg.confirmed, orgs.confirmed),
      stage(L.seg.onboarding, orgs.onboarding),
      stage(L.seg.activated, orgs.activated),
      stage(L.seg.paid, orgs.paid),
      stage(L.seg.orgTest, orgs.test),
      [],
      [L.parentFunnel, L.count, L.meaning],
      stage(L.seg.parentsTotal, parents.total),
      stage(L.seg.withoutChild, parents.withoutChild),
      stage(L.seg.withChild, parents.withChild),
      stage(L.seg.connected, parents.connected),
      stage(L.seg.parentTest, parents.test),
      [],
      [L.test, L.count],
      ...metrics.segments.testOrgs.map((o) => [text(o.name), null, o.reason]),
    ],
    [36, 10, 80]
  )

  add(
    L.sheets.weeks,
    [
      [L.week, L.weekSignups, L.weekGrowth, L.newOrgs, L.weekActiveParents, L.weekActiveStaff],
      ...metrics.weekly.map((w) => [
        w.week,
        w.signups,
        w.signupGrowthPct,
        w.newOrgs,
        w.activeParents,
        w.activeStaff,
      ]),
    ],
    [22, 14, 22, 18, 20, 22]
  )

  add(
    L.sheets.days,
    [
      [L.day, L.newParents, L.newStaff, L.weekActiveParents, L.weekActiveStaff],
      ...metrics.byDay.map((d) => [d.day, d.parents, d.staff, d.activeParents, d.activeStaff]),
    ],
    [14, 16, 18, 20, 22]
  )

  add(
    L.sheets.months,
    [
      [L.month, L.currency, L.received, L.recognized],
      ...revenue.byMonth.map((m) => [m.month, m.currency, m.received, m.recognized]),
    ],
    [12, 10, 16, 20]
  )

  add(
    L.sheets.payments,
    [
      [L.date, L.payer, L.amount, L.currency, L.method, L.from, L.months, L.source, L.note],
      ...revenue.entries.map((e) => [
        e.receivedOn,
        text(e.orgName),
        e.amount,
        e.currency,
        L.methods[e.method],
        e.periodStart,
        e.months,
        L.sources[e.source],
        text(e.note),
      ]),
    ],
    [12, 32, 14, 8, 20, 16, 10, 12, 36]
  )

  const weekNumbers = Array.from({ length: RETENTION_WEEKS }, (_, k) => k)
  add(
    L.sheets.retention,
    [
      [L.retentionNote],
      [L.cohort, L.cohortSize, ...weekNumbers.map((k) => L.weekN(k))],
      ...metrics.retention.map((c) => [c.week, c.size, ...c.weeks]),
    ],
    [20, 12, ...weekNumbers.map(() => 12)]
  )

  return write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}
