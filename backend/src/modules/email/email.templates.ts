/**
 * Email HTML templates for Nuroo transactional emails.
 *
 * All templates are inline-styled (email clients strip <style> blocks).
 * Supports languages: ru, en, ky
 */

export type EmailLang = 'ru' | 'en' | 'ky'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://usenuroo.com'
const LOGO_URL = 'https://usenuroo.com/logo.png'
const TEAL = '#0D9488'
const BG = '#F8FAFC'
const CARD_BG = '#FFFFFF'
const TEXT = '#1E293B'
const MUTED = '#64748B'

// ─── i18n ─────────────────────────────────────────────────────────────────────

const T = {
  ru: {
    footer_unsub: 'Отписаться',
    open_app: 'Перейти в приложение',
    specialist: 'Специалист',
    service: 'Услуга',
    date: 'Дата',
    time: 'Время',
    org: 'Организация',
    group: 'Группа',
    start: 'Старт',
    plan: 'Тариф',
    amount: 'Сумма',
    paid_until: 'Оплачено до',
    join_meet: 'Присоединиться к Google Meet',
    online_label: 'Занятие проводится онлайн:',
    online_label_pl: 'Занятия проводятся онлайн:',
    cancel_note: 'Для отмены записи перейдите в приложение не позднее чем за 2 часа до начала.',
    ignore_note: 'Если вы не регистрировались на Nuroo, просто проигнорируйте это письмо.',

    welcome_subject: 'Добро пожаловать в Nuroo!',
    welcome_h1: 'Добро пожаловать в Nuroo!',
    welcome_hi: (name: string) => `Привет, ${name}! 👋`,
    welcome_body:
      'Nuroo — платформа для развития детей. Здесь вы найдёте специалистов, запишетесь на занятия и будете следить за прогрессом ребёнка в одном месте.',

    booking_confirmed_subject: (name: string, time: string) =>
      `Запись подтверждена: ${name} · ${time}`,
    booking_confirmed_h1: 'Запись подтверждена ✅',
    booking_requested_subject: (name: string, time: string) =>
      `Заявка отправлена: ${name} · ${time}`,
    booking_requested_h1: 'Заявка отправлена',
    booking_requested_body: (name: string) =>
      `${name}, мы передали вашу заявку. Запись ещё не подтверждена: напишем, когда центр ответит.`,
    staff_booking_subject: (date: string, time: string) => `Новая запись: ${date}, ${time}`,
    staff_booking_h1: 'Новая запись',
    staff_booking_body: 'Родитель записался и ждёт ответа. Подтвердите или отмените запись.',
    staff_booking_wait: 'К вам записались. Администратор подтвердит или отменит запись.',
    staff_booking_button: 'Открыть записи',
    parent: 'Родитель',
    booking_confirmed_body: (name: string) => `${name}, ваша запись успешно оформлена.`,

    reminder_subject: (label: string, time: string) => `Напоминание: занятие ${label} · ${time}`,
    reminder_h1: (label: string) => `Напоминание: занятие ${label} ⏰`,
    reminder_body: (name: string, label: string) =>
      `${name}, у вас занятие <strong>${label}</strong>.`,
    reminder_soon: 'через 1 час',
    reminder_tomorrow: 'завтра',
    open_booking: 'Открыть запись',

    cohort_subject: (title: string) => `Запись в группу: ${title}`,
    cohort_h1: 'Вы записаны в группу 🎉',
    cohort_body: (name: string) => `${name}, вы успешно записаны в группу.`,
    cohort_link: 'Перейти к группе',
    cohort_meet_link: 'Ссылка на Google Meet',

    report_subject: (child: string) => `Отчёт о прогрессе ${child}`,
    report_h1: 'Новый отчёт готов 📊',
    report_body: (name: string, specialist: string, org: string, child: string) =>
      `${name}, специалист <strong>${specialist}</strong> из <strong>${org}</strong> добавил отчёт о прогрессе ${child}.`,
    report_link: 'Посмотреть отчёт',

    payment_subject: (plan: string) => `Оплата ${plan} прошла успешно`,
    payment_h1: 'Оплата прошла успешно ✅',
    payment_body: (name: string) => `${name}, оплата тарифа принята.`,
    payment_link: 'Перейти в биллинг',

    trial_ending_subject: (days: number) => `Бесплатный доступ заканчивается через ${days} дн.`,
    trial_ending_h1: 'Бесплатный доступ скоро закончится ⏳',
    trial_ending_body: (name: string, orgName: string, days: number) =>
      `${name}, у организации <strong>${orgName}</strong> через <strong>${days} дн.</strong> закончится бесплатный доступ к расширенным инструментам Nuroo — управлению командой, отчётам, посещаемости и другим функциям. Регистрация и профиль в маркетплейсе остаются бесплатными всегда. Выберите тариф, чтобы продолжить работу без перерыва.`,
    trial_cta: 'Выбрать тариф',

    trial_ended_subject: 'Бесплатный доступ закончился',
    trial_ended_h1: 'Бесплатный доступ закончился',
    trial_ended_body: (name: string, orgName: string) =>
      `${name}, у организации <strong>${orgName}</strong> закончился бесплатный доступ к расширенным инструментам Nuroo. Профиль и размещение в маркетплейсе остаются доступны бесплатно. Чтобы вернуть управление командой, отчёты, посещаемость и другие функции — выберите тариф. Все ваши данные сохранены.`,

    password_reset_subject: 'Сброс пароля — Nuroo',
    password_reset_h1: 'Сброс пароля 🔑',
    password_reset_body:
      'Мы получили запрос на сброс пароля для вашего аккаунта Nuroo. Нажмите кнопку ниже, чтобы установить новый пароль.',
    password_reset_button: 'Установить новый пароль',
    password_reset_expiry: 'Ссылка действительна в течение 1 часа.',
    password_reset_ignore:
      'Если вы не запрашивали сброс пароля — просто проигнорируйте это письмо. Ваш пароль останется прежним.',

    app_update_subject: 'Теперь в Nuroo можно найти центр и сразу записаться 🎉',
    app_update_h1: 'Nuroo стал ещё удобнее 🎉',
    app_update_intro: (name: string) =>
      `${name ? `${name}, ` : ''}теперь в Nuroo можно найти детский центр или специалиста рядом с вами и сразу записаться на занятие — прямо в приложении.`,
    app_update_feature_1: '🔍 Каталог центров и специалистов рядом с вами',
    app_update_feature_2: '📅 Запись на занятие в пару касаний',
    app_update_feature_3: '📈 Задания и прогресс ребёнка — всегда под рукой',
    app_update_cta: 'Обновите приложение, чтобы попробовать:',
    app_update_ios: 'Скачать в App Store',
    app_update_android: 'Скачать в Google Play',
  },
  en: {
    footer_unsub: 'Unsubscribe',
    open_app: 'Open app',
    specialist: 'Specialist',
    service: 'Service',
    date: 'Date',
    time: 'Time',
    org: 'Organization',
    group: 'Group',
    start: 'Start',
    plan: 'Plan',
    amount: 'Amount',
    paid_until: 'Paid until',
    join_meet: 'Join Google Meet',
    online_label: 'Session is online:',
    online_label_pl: 'Sessions are online:',
    cancel_note: 'To cancel, open the app at least 2 hours before the session.',
    ignore_note: "If you didn't register on Nuroo, please ignore this email.",

    welcome_subject: 'Welcome to Nuroo!',
    welcome_h1: 'Welcome to Nuroo!',
    welcome_hi: (name: string) => `Hi, ${name}! 👋`,
    welcome_body:
      "Nuroo is a platform for child development. Find specialists, book sessions and track your child's progress — all in one place.",

    booking_confirmed_subject: (name: string, time: string) =>
      `Booking confirmed: ${name} · ${time}`,
    booking_confirmed_h1: 'Booking confirmed ✅',
    booking_requested_subject: (name: string, time: string) => `Request sent: ${name} · ${time}`,
    booking_requested_h1: 'Request sent',
    booking_requested_body: (name: string) =>
      `${name}, we passed your request on. It is not confirmed yet: we will write when the centre answers.`,
    staff_booking_subject: (date: string, time: string) => `New booking: ${date}, ${time}`,
    staff_booking_h1: 'New booking',
    staff_booking_body:
      'A parent booked and is waiting for an answer. Confirm or cancel the booking.',
    staff_booking_wait: 'A parent booked you. An admin will confirm or cancel the booking.',
    staff_booking_button: 'Open bookings',
    parent: 'Parent',
    booking_confirmed_body: (name: string) => `${name}, your booking has been confirmed.`,

    reminder_subject: (label: string, time: string) => `Reminder: session ${label} · ${time}`,
    reminder_h1: (label: string) => `Reminder: session ${label} ⏰`,
    reminder_body: (name: string, label: string) =>
      `${name}, you have a session <strong>${label}</strong>.`,
    reminder_soon: 'in 1 hour',
    reminder_tomorrow: 'tomorrow',
    open_booking: 'Open booking',

    cohort_subject: (title: string) => `Enrolled in group: ${title}`,
    cohort_h1: 'You are enrolled in a group 🎉',
    cohort_body: (name: string) => `${name}, you have been successfully enrolled.`,
    cohort_link: 'Go to group',
    cohort_meet_link: 'Google Meet link',

    report_subject: (child: string) => `Progress report for ${child}`,
    report_h1: 'New report is ready 📊',
    report_body: (name: string, specialist: string, org: string, child: string) =>
      `${name}, <strong>${specialist}</strong> from <strong>${org}</strong> has added a progress report for ${child}.`,
    report_link: 'View report',

    payment_subject: (plan: string) => `Payment for ${plan} successful`,
    payment_h1: 'Payment successful ✅',
    payment_body: (name: string) => `${name}, your plan payment has been accepted.`,
    payment_link: 'Go to billing',

    trial_ending_subject: (days: number) =>
      `Your free access ends in ${days} day${days === 1 ? '' : 's'}`,
    trial_ending_h1: 'Your free access is ending soon ⏳',
    trial_ending_body: (name: string, orgName: string, days: number) =>
      `${name}, free access to Nuroo's advanced tools for <strong>${orgName}</strong> — team management, reports, attendance, and more — ends in <strong>${days} day${days === 1 ? '' : 's'}</strong>. Registration and your marketplace listing stay free forever. Choose a plan to keep working without interruption.`,
    trial_cta: 'Choose a plan',

    trial_ended_subject: 'Your free access has ended',
    trial_ended_h1: 'Your free access has ended',
    trial_ended_body: (name: string, orgName: string) =>
      `${name}, free access to Nuroo's advanced tools for <strong>${orgName}</strong> has ended. Your profile and marketplace listing stay free. To bring back team management, reports, attendance, and more, choose a plan. All your data is safe.`,

    password_reset_subject: 'Reset your password — Nuroo',
    password_reset_h1: 'Reset your password 🔑',
    password_reset_body:
      'We received a request to reset the password for your Nuroo account. Click the button below to set a new password.',
    password_reset_button: 'Set new password',
    password_reset_expiry: 'This link is valid for 1 hour.',
    password_reset_ignore:
      'If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.',

    app_update_subject: 'Now on Nuroo: find a center and book instantly 🎉',
    app_update_h1: 'Nuroo just got better 🎉',
    app_update_intro: (name: string) =>
      `${name ? `${name}, ` : ''}you can now find a child development center or specialist near you and book a session right in the app.`,
    app_update_feature_1: '🔍 A catalog of centers and specialists near you',
    app_update_feature_2: '📅 Book a session in a couple of taps',
    app_update_feature_3: "📈 Your child's tasks and progress, always at hand",
    app_update_cta: 'Update the app to try it out:',
    app_update_ios: 'Download on the App Store',
    app_update_android: 'Get it on Google Play',
  },
  ky: {
    footer_unsub: 'Жазылуудан баш тарт',
    open_app: 'Колдонмого өт',
    specialist: 'Адис',
    service: 'Кызмат',
    date: 'Күн',
    time: 'Убакыт',
    org: 'Уюм',
    group: 'Топ',
    start: 'Башталуу',
    plan: 'Тариф',
    amount: 'Сумма',
    paid_until: 'Төлөнгөн мөөнөт',
    join_meet: "Google Meet'ке кошулуу",
    online_label: 'Сабак онлайн өтөт:',
    online_label_pl: 'Сабактар онлайн өтөт:',
    cancel_note:
      'Жазылууну жокко чыгаруу үчүн сабак башталганга 2 саат калганда колдонмого кириңиз.',
    ignore_note: 'Эгер Nurooго катталбасаңыз, бул катты жөн эле өткөрүп жибериңиз.',

    welcome_subject: 'Nurooго кош келиңиз!',
    welcome_h1: 'Nurooго кош келиңиз!',
    welcome_hi: (name: string) => `Саламатсызбы, ${name}! 👋`,
    welcome_body:
      'Nuroo — балдардын өнүгүүсүнө арналган платформа. Адистерди табыңыз, сабактарга жазылыңыз жана балаңыздын ийгиликтерин бир жерден байкаңыз.',

    booking_confirmed_subject: (name: string, time: string) =>
      `Жазылуу ырасталды: ${name} · ${time}`,
    booking_confirmed_h1: 'Жазылуу ырасталды ✅',
    booking_requested_subject: (name: string, time: string) =>
      `Өтүнмө жөнөтүлдү: ${name} · ${time}`,
    booking_requested_h1: 'Өтүнмө жөнөтүлдү',
    booking_requested_body: (name: string) =>
      `${name}, өтүнмөңүз жөнөтүлдү. Жазылуу азырынча ырастала элек: борбор жооп бергенде жазабыз.`,
    staff_booking_subject: (date: string, time: string) => `Жаңы жазылуу: ${date}, ${time}`,
    staff_booking_h1: 'Жаңы жазылуу',
    staff_booking_body:
      'Ата-эне жазылды жана жооп күтүп жатат. Жазылууну ырастаңыз же жокко чыгарыңыз.',
    staff_booking_wait: 'Сизге жазылышты. Администратор жазылууну ырастайт же жокко чыгарат.',
    staff_booking_button: 'Жазылууларды ачуу',
    parent: 'Ата-эне',
    booking_confirmed_body: (name: string) => `${name}, жазылуунуз ырасталды.`,

    reminder_subject: (label: string, time: string) => `Эскертүү: сабак ${label} · ${time}`,
    reminder_h1: (label: string) => `Эскертүү: сабак ${label} ⏰`,
    reminder_body: (name: string, label: string) => `${name}, сабагыңыз <strong>${label}</strong>.`,
    reminder_soon: '1 сааттан кийин',
    reminder_tomorrow: 'эртең',
    open_booking: 'Жазылууну ачуу',

    cohort_subject: (title: string) => `Топко жазылдыңыз: ${title}`,
    cohort_h1: 'Топко жазылдыңыз 🎉',
    cohort_body: (name: string) => `${name}, топко ийгиликтүү жазылдыңыз.`,
    cohort_link: 'Топко өтүү',
    cohort_meet_link: 'Google Meet шилтемеси',

    report_subject: (child: string) => `${child} жөнүндө отчёт`,
    report_h1: 'Жаңы отчёт даяр 📊',
    report_body: (name: string, specialist: string, org: string, child: string) =>
      `${name}, <strong>${org}</strong> уюмунун адиси <strong>${specialist}</strong> ${child} жөнүндө отчёт кошту.`,
    report_link: 'Отчётту көрүү',

    payment_subject: (plan: string) => `${plan} тарифи үчүн төлөм ийгиликтүү`,
    payment_h1: 'Төлөм ийгиликтүү өттү ✅',
    payment_body: (name: string) => `${name}, тариф төлөмүңүз кабыл алынды.`,
    payment_link: 'Биллингге өтүү',

    trial_ending_subject: (days: number) => `Акысыз мүмкүнчүлүк ${days} күндөн кийин бүтөт`,
    trial_ending_h1: 'Акысыз мүмкүнчүлүк жакында бүтөт ⏳',
    trial_ending_body: (name: string, orgName: string, days: number) =>
      `${name}, <strong>${orgName}</strong> уюмунун Nuroo өркүндөтүлгөн куралдарына (команданы башкаруу, отчёттор, катышуу эсеби жана башкалар) акысыз мүмкүнчүлүгү <strong>${days} күндөн</strong> кийин бүтөт. Каттоо жана маркетплейсте жарыялоо ар дайым акысыз бойдон калат. Үзгүлтүксүз иштөө үчүн тарифти тандаңыз.`,
    trial_cta: 'Тарифти тандоо',

    trial_ended_subject: 'Акысыз мүмкүнчүлүк бүттү',
    trial_ended_h1: 'Акысыз мүмкүнчүлүк бүттү',
    trial_ended_body: (name: string, orgName: string) =>
      `${name}, <strong>${orgName}</strong> уюмунун Nuroo өркүндөтүлгөн куралдарына акысыз мүмкүнчүлүгү бүттү. Профиль жана маркетплейсте жарыялоо акысыз бойдон калат. Команданы башкаруу, отчёттор, катышуу эсебин кайра алуу үчүн тарифти тандаңыз. Бардык маалыматтарыңыз сакталды.`,

    password_reset_subject: 'Сырсөздү калыбына келтирүү — Nuroo',
    password_reset_h1: 'Сырсөздү калыбына келтирүү 🔑',
    password_reset_body:
      'Nuroo аккаунтуңуздун сырсөзүн калыбына келтирүү суроо-талабы алынды. Жаңы сырсөз коюу үчүн төмөндөгү баскычты басыңыз.',
    password_reset_button: 'Жаңы сырсөз коюу',
    password_reset_expiry: 'Шилтеме 1 саат ичинде жарактуу.',
    password_reset_ignore:
      'Эгер сиз сырсөз калыбына келтирүүнү суранбасаңыз, бул катты жөн эле этибарга албаңыз.',

    app_update_subject: 'Эми Nurooдо борборду табып, дароо жазыла аласыз 🎉',
    app_update_h1: 'Nuroo мурункудан да ыңгайлуу болду 🎉',
    app_update_intro: (name: string) =>
      `${name ? `${name}, ` : ''}эми Nurooдо жаныңыздагы балдар борборун же адисти таап, сабакка колдонмонун өзүндө эле дароо жазыла аласыз.`,
    app_update_feature_1: '🔍 Жаныңыздагы борборлор менен адистердин каталогу',
    app_update_feature_2: '📅 Сабакка бир нече басуу менен жазылуу',
    app_update_feature_3: '📈 Баланын тапшырмалары жана прогресси — дайыма колдо',
    app_update_cta: 'Байкап көрүү үчүн колдонмону жаңыртыңыз:',
    app_update_ios: 'App Store’дон жүктөө',
    app_update_android: 'Google Play’дан алуу',
  },
}

// ─── Layout helpers ────────────────────────────────────────────────────────────

function layout(title: string, body: string, lang: EmailLang = 'ru'): string {
  const t = T[lang]
  return `
<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:${BG};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:${BG};min-height:100vh;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table width="100%" style="max-width:560px;" cellpadding="0" cellspacing="0">
          <!-- Logo header -->
          <tr>
            <td align="center" style="padding-bottom:24px;">
              <a href="${APP_URL}" style="text-decoration:none;">
                <img src="${LOGO_URL}" alt="Nuroo" width="120" height="120"
                  style="display:block;width:120px;height:120px;object-fit:contain;border-radius:24px;" />
              </a>
            </td>
          </tr>
          <!-- Card -->
          <tr>
            <td style="background:${CARD_BG};border-radius:16px;padding:40px 32px;box-shadow:0 1px 3px rgba(0,0,0,0.07);">
              ${body}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td align="center" style="padding-top:24px;">
              <p style="margin:0;font-size:12px;color:${MUTED};">
                © ${new Date().getFullYear()} Nuroo · <a href="${APP_URL}/unsubscribe" style="color:${MUTED};">${t.footer_unsub}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/** For text people type themselves: a name must never turn into a link inside our email. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

function longDate(date: string, lang: EmailLang = 'ru'): string {
  const locale = lang === 'en' ? 'en-US' : lang === 'ky' ? 'ky-KG' : 'ru-RU'
  return new Date(date + 'T12:00:00Z').toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function h1(text: string): string {
  return `<h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:${TEXT};">${text}</h1>`
}

function p(text: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${TEXT};">${text}</p>`
}

function muted(text: string): string {
  return `<p style="margin:0 0 8px;font-size:13px;color:${MUTED};">${text}</p>`
}

function button(text: string, url: string): string {
  return `
<table cellpadding="0" cellspacing="0" style="margin:24px 0 8px;">
  <tr>
    <td style="background:${TEAL};border-radius:10px;">
      <a href="${url}" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:600;color:#fff;text-decoration:none;">${text}</a>
    </td>
  </tr>
</table>`
}

function infoRow(label: string, value: string): string {
  return `
<tr>
  <td style="padding:6px 0;font-size:13px;color:${MUTED};width:120px;vertical-align:top;">${label}</td>
  <td style="padding:6px 0;font-size:13px;color:${TEXT};font-weight:500;">${value}</td>
</tr>`
}

function infoTable(rows: string): string {
  return `
<table style="width:100%;margin:16px 0;border-top:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;">
  ${rows}
</table>`
}

// ─── Templates ────────────────────────────────────────────────────────────────

export interface WelcomeTemplateData {
  name: string
  lang?: EmailLang
}

export function welcomeTemplate(data: WelcomeTemplateData): { subject: string; html: string } {
  const t = T[data.lang ?? 'ru']
  const body = `
    ${h1(t.welcome_h1)}
    ${p(t.welcome_hi(data.name))}
    ${p(t.welcome_body)}
    ${button(t.open_app, APP_URL)}
    ${muted(t.ignore_note)}
  `
  return {
    subject: t.welcome_subject,
    html: layout(t.welcome_subject, body, data.lang),
  }
}

export interface BookingConfirmedTemplateData {
  parentName: string
  specialistName: string
  serviceName?: string | null
  date: string
  startTime: string
  endTime: string
  orgName: string
  bookingId: string
  meetingUrl?: string | null
  lang?: EmailLang
}

export function bookingConfirmedTemplate(data: BookingConfirmedTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const locale = data.lang === 'en' ? 'en-US' : data.lang === 'ky' ? 'ky-KG' : 'ru-RU'
  const dateFormatted = new Date(data.date + 'T12:00:00Z').toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const rows = [
    infoRow(t.specialist, escapeHtml(data.specialistName)),
    data.serviceName ? infoRow(t.service, escapeHtml(data.serviceName)) : '',
    infoRow(t.date, dateFormatted),
    infoRow(t.time, `${data.startTime} – ${data.endTime}`),
    data.orgName ? infoRow(t.org, escapeHtml(data.orgName)) : '',
  ].join('')

  const meetBlock = data.meetingUrl
    ? `${p(t.online_label)}${button(t.join_meet, data.meetingUrl)}`
    : ''

  const body = `
    ${h1(t.booking_confirmed_h1)}
    ${p(t.booking_confirmed_body(escapeHtml(data.parentName)))}
    ${infoTable(rows)}
    ${meetBlock}
    ${muted(t.cancel_note)}
  `
  const subject = t.booking_confirmed_subject(data.specialistName, data.startTime)
  return { subject, html: layout(subject, body, data.lang) }
}

export function bookingRequestedTemplate(
  data: Omit<BookingConfirmedTemplateData, 'bookingId' | 'meetingUrl'>
): { subject: string; html: string } {
  const t = T[data.lang ?? 'ru']
  const rows = [
    infoRow(t.specialist, escapeHtml(data.specialistName)),
    data.serviceName ? infoRow(t.service, escapeHtml(data.serviceName)) : '',
    infoRow(t.date, longDate(data.date, data.lang)),
    infoRow(t.time, `${data.startTime} – ${data.endTime}`),
    data.orgName ? infoRow(t.org, escapeHtml(data.orgName)) : '',
  ].join('')
  const body = `
    ${h1(t.booking_requested_h1)}
    ${p(t.booking_requested_body(escapeHtml(data.parentName)))}
    ${infoTable(rows)}
  `
  const subject = t.booking_requested_subject(data.specialistName, data.startTime)
  return { subject, html: layout(t.booking_requested_h1, body, data.lang) }
}

export interface StaffNewBookingTemplateData {
  orgId: string
  parentName: string
  serviceName?: string | null
  date: string
  startTime: string
  endTime: string
  canDecide: boolean
  lang?: EmailLang
}

export function staffNewBookingTemplate(data: StaffNewBookingTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const rows = [
    infoRow(t.parent, escapeHtml(data.parentName)),
    data.serviceName ? infoRow(t.service, escapeHtml(data.serviceName)) : '',
    infoRow(t.date, longDate(data.date, data.lang)),
    infoRow(t.time, `${data.startTime} – ${data.endTime}`),
  ].join('')
  const link = `${APP_URL}/b2b/bookings?orgId=${encodeURIComponent(data.orgId)}`
  const body = `
    ${h1(t.staff_booking_h1)}
    ${p(data.canDecide ? t.staff_booking_body : t.staff_booking_wait)}
    ${infoTable(rows)}
    ${data.canDecide ? button(t.staff_booking_button, link) : ''}
  `
  const subject = t.staff_booking_subject(longDate(data.date, data.lang), data.startTime)
  return { subject, html: layout(t.staff_booking_h1, body, data.lang) }
}

export interface BookingReminderTemplateData {
  parentName: string
  specialistName: string
  date: string
  startTime: string
  endTime: string
  hoursUntil: number
  meetingUrl?: string | null
  bookingId: string
  lang?: EmailLang
}

export function bookingReminderTemplate(data: BookingReminderTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const locale = data.lang === 'en' ? 'en-US' : data.lang === 'ky' ? 'ky-KG' : 'ru-RU'
  const timeLabel = data.hoursUntil === 1 ? t.reminder_soon : t.reminder_tomorrow
  const dateFormatted = new Date(data.date + 'T12:00:00Z').toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  const meetBlock = data.meetingUrl
    ? button(t.join_meet, data.meetingUrl)
    : button(t.open_booking, `${APP_URL}/b2b/bookings/${data.bookingId}`)

  const body = `
    ${h1(t.reminder_h1(timeLabel))}
    ${p(t.reminder_body(data.parentName, timeLabel))}
    ${infoTable(
      [
        infoRow(t.specialist, data.specialistName),
        infoRow(t.date, dateFormatted),
        infoRow(t.time, `${data.startTime} – ${data.endTime}`),
      ].join('')
    )}
    ${meetBlock}
  `
  const subject = t.reminder_subject(timeLabel, data.startTime)
  return { subject, html: layout(subject, body, data.lang) }
}

export interface CohortEnrollmentTemplateData {
  parentName: string
  cohortTitle: string
  specialistName: string
  orgName: string
  startDate: string
  cohortId: string
  orgId: string
  meetingUrl?: string | null
  lang?: EmailLang
}

export function cohortEnrollmentTemplate(data: CohortEnrollmentTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const locale = data.lang === 'en' ? 'en-US' : data.lang === 'ky' ? 'ky-KG' : 'ru-RU'
  const dateFormatted = new Date(data.startDate + 'T12:00:00Z').toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const meetBlock = data.meetingUrl
    ? `${p(t.online_label_pl)}${button(t.cohort_meet_link, data.meetingUrl)}`
    : ''

  const body = `
    ${h1(t.cohort_h1)}
    ${p(t.cohort_body(data.parentName))}
    ${infoTable(
      [
        infoRow(t.group, data.cohortTitle),
        infoRow(t.specialist, data.specialistName),
        infoRow(t.org, data.orgName),
        infoRow(t.start, dateFormatted),
      ].join('')
    )}
    ${meetBlock}
    ${button(t.cohort_link, `${APP_URL}/marketplace/${data.orgId}/courses/${data.cohortId}`)}
  `
  const subject = t.cohort_subject(data.cohortTitle)
  return { subject, html: layout(subject, body, data.lang) }
}

export interface BookingCancelledTemplateData {
  parentName: string
  specialistName: string
  date: string
  startTime: string
  reason?: string | null
  lang?: EmailLang
}

export function bookingCancelledTemplate(data: BookingCancelledTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const locale = data.lang === 'en' ? 'en-US' : data.lang === 'ky' ? 'ky-KG' : 'ru-RU'
  const dateFormatted = new Date(data.date + 'T12:00:00Z').toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const cancelledH1: Record<EmailLang, string> = {
    ru: 'Запись отменена ❌',
    en: 'Booking cancelled ❌',
    ky: 'Жазылуу жокко чыгарылды ❌',
  }
  const cancelledBody: Record<EmailLang, string> = {
    ru: `${escapeHtml(data.parentName)}, ваша запись была отменена.`,
    en: `${escapeHtml(data.parentName)}, your booking has been cancelled.`,
    ky: `${escapeHtml(data.parentName)}, жазылуунуз жокко чыгарылды.`,
  }
  const reasonLabel: Record<EmailLang, string> = {
    ru: 'Причина',
    en: 'Reason',
    ky: 'Себеп',
  }
  const cancelledSubject: Record<EmailLang, string> = {
    ru: `Запись отменена: ${data.specialistName} · ${data.startTime}`,
    en: `Booking cancelled: ${data.specialistName} · ${data.startTime}`,
    ky: `Жазылуу жокко чыгарылды: ${data.specialistName} · ${data.startTime}`,
  }

  const lang = data.lang ?? 'ru'
  const rows = [
    infoRow(t.specialist, escapeHtml(data.specialistName)),
    infoRow(t.date, dateFormatted),
    infoRow(t.time, data.startTime),
    data.reason ? infoRow(reasonLabel[lang], escapeHtml(data.reason)) : '',
  ].join('')

  const body = `
    ${h1(cancelledH1[lang])}
    ${p(cancelledBody[lang])}
    ${infoTable(rows)}
    ${button(t.open_app, 'https://usenuroo.com')}
  `
  const subject = cancelledSubject[lang]
  return { subject, html: layout(subject, body, data.lang) }
}

export interface ReportReadyTemplateData {
  parentName: string
  childName: string
  specialistName: string
  orgName: string
  orgId: string
  childId: string
  lang?: EmailLang
}

export function reportReadyTemplate(data: ReportReadyTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const body = `
    ${h1(t.report_h1)}
    ${p(t.report_body(data.parentName, data.specialistName, data.orgName, data.childName))}
    ${button(t.report_link, `${APP_URL}/b2b/children/${data.childId}`)}
  `
  const subject = t.report_subject(data.childName)
  return { subject, html: layout(subject, body, data.lang) }
}

export interface PaymentSucceededTemplateData {
  orgAdminName: string
  planName: string
  amountKgs: number
  periodEnd: string
  orgId: string
  lang?: EmailLang
}

export function paymentSucceededTemplate(data: PaymentSucceededTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const locale = data.lang === 'en' ? 'en-US' : data.lang === 'ky' ? 'ky-KG' : 'ru-RU'
  const periodEnd = new Date(data.periodEnd + 'T12:00:00Z').toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const body = `
    ${h1(t.payment_h1)}
    ${p(t.payment_body(data.orgAdminName))}
    ${infoTable(
      [
        infoRow(t.plan, data.planName),
        infoRow(t.amount, `${data.amountKgs.toLocaleString('ru-RU')} KGS`),
        infoRow(t.paid_until, periodEnd),
      ].join('')
    )}
    ${button(t.payment_link, `${APP_URL}/b2b/billing`)}
  `
  const subject = t.payment_subject(data.planName)
  return { subject, html: layout(subject, body, data.lang) }
}

export interface TrialEndingTemplateData {
  orgAdminName: string
  orgName: string
  daysRemaining: number
  orgId: string
  lang?: EmailLang
}

export function trialEndingTemplate(data: TrialEndingTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const body = `
    ${h1(t.trial_ending_h1)}
    ${p(t.trial_ending_body(data.orgAdminName, data.orgName, data.daysRemaining))}
    ${button(t.trial_cta, `${APP_URL}/b2b/billing`)}
  `
  const subject = t.trial_ending_subject(data.daysRemaining)
  return { subject, html: layout(subject, body, data.lang) }
}

export interface TrialEndedTemplateData {
  orgAdminName: string
  orgName: string
  orgId: string
  lang?: EmailLang
}

export function trialEndedTemplate(data: TrialEndedTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const body = `
    ${h1(t.trial_ended_h1)}
    ${p(t.trial_ended_body(data.orgAdminName, data.orgName))}
    ${button(t.trial_cta, `${APP_URL}/b2b/billing`)}
  `
  return {
    subject: t.trial_ended_subject,
    html: layout(t.trial_ended_subject, body, data.lang),
  }
}

export interface AppUpdateTemplateData {
  name?: string
  iosUrl: string
  androidUrl: string
  lang?: EmailLang
}

export function appUpdateTemplate(data: AppUpdateTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const features = [t.app_update_feature_1, t.app_update_feature_2, t.app_update_feature_3]
    .map((f) => `<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:${TEXT};">${f}</p>`)
    .join('')
  const body = `
    ${h1(t.app_update_h1)}
    ${p(t.app_update_intro(data.name ?? ''))}
    <div style="margin:0 0 20px;">${features}</div>
    ${p(`<strong>${t.app_update_cta}</strong>`)}
    ${button(t.app_update_ios, data.iosUrl)}
    <div style="height:10px;"></div>
    ${button(t.app_update_android, data.androidUrl)}
  `
  return {
    subject: t.app_update_subject,
    html: layout(t.app_update_subject, body, data.lang),
  }
}

export interface PasswordResetTemplateData {
  resetUrl: string
  lang?: EmailLang
}

export function passwordResetTemplate(data: PasswordResetTemplateData): {
  subject: string
  html: string
} {
  const t = T[data.lang ?? 'ru']
  const body = `
    ${h1(t.password_reset_h1)}
    ${p(t.password_reset_body)}
    ${button(t.password_reset_button, data.resetUrl)}
    ${p(`<span style="color:${MUTED};font-size:13px;">${t.password_reset_expiry}</span>`)}
    ${p(`<span style="color:${MUTED};font-size:12px;">${t.password_reset_ignore}</span>`)}
  `
  return {
    subject: t.password_reset_subject,
    html: layout(t.password_reset_subject, body, data.lang),
  }
}
