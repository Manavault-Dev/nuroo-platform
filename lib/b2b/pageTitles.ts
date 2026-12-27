/**
 * The title shown in the top bar for each dashboard page. The page itself does not
 * repeat it: one title, in one place.
 *
 * A section's name is the same as in the menu, so what you clicked is what you see.
 * Pure, so every route is unit-tested (a route missing here used to show "Home").
 */

export type PageTitle =
  /** a text from the `b2b.header` messages */
  | { source: 'header'; key: string }
  /** a text from the `b2b.sidebar` messages (the menu's own labels) */
  | { source: 'sidebar'; key: string }
  /** a name that is not translated (as in the menu) */
  | { source: 'text'; text: string }

type Spec = PageTitle | ((opts: PageTitleOptions) => PageTitle)

export interface PageTitleOptions {
  /** an organization admin sees "Finance"; a specialist sees the same page as "Attendance" */
  isOrgAdmin: boolean
}

const header = (key: string): PageTitle => ({ source: 'header', key })
const sidebar = (key: string): PageTitle => ({ source: 'sidebar', key })
const text = (value: string): PageTitle => ({ source: 'text', text: value })

// Order does not matter: the longest matching path wins.
const TITLES: Array<[path: string, title: Spec]> = [
  ['/b2b/children', header('children')],
  ['/b2b/groups', header('groups')],
  ['/b2b/news', header('news')],
  ['/b2b/assignments', header('assignments')],
  ['/b2b/reports', header('reports')],
  ['/b2b/team', header('team')],
  ['/b2b/invites', header('invites')],
  ['/b2b/organization', header('organization')],
  ['/b2b/settings', header('settings')],
  ['/b2b/content', header('content')],
  ['/b2b/onboarding', header('onboarding')],
  ['/b2b/brand', header('brand')],
  ['/b2b/notifications', header('notifications')],
  ['/b2b/admin', header('admin')],

  ['/b2b/courses', sidebar('courses')],
  ['/b2b/video-courses', text('Видеокурсы')],
  // an administrator's page also holds the inquiries board, and the menu says so
  ['/b2b/bookings', ({ isOrgAdmin }) => sidebar(isOrgAdmin ? 'bookingsAndLeads' : 'bookings')],
  ['/b2b/events', sidebar('events')],
  ['/b2b/branches', sidebar('branches')],
  // the old inquiries page now redirects to the bookings page
  ['/b2b/leads', ({ isOrgAdmin }) => sidebar(isOrgAdmin ? 'bookingsAndLeads' : 'bookings')],
  ['/b2b/billing', sidebar('billing')],
  ['/b2b/invoices', sidebar('billing')],
  ['/b2b/integrations', sidebar('integrations')],
  ['/b2b/finance', sidebar('finance')],
  ['/b2b/attendance', sidebar('attendance')],

  ['/b2b/admin/metrics', text('Метрики')],
  ['/b2b/admin/revenue', text('Доходы')],
  ['/b2b/admin/pulse', text('Пульс')],
  ['/b2b/admin/accounts', text('Аккаунты')],
  ['/b2b/admin/system', text('App Control')],
  ['/b2b/admin/catalog', text('Каталог организаций')],
  ['/b2b/admin/org-claims', text('Заявки на подключение')],
  ['/b2b/admin/access', text('Доступ организаций')],
]

const DASHBOARD = header('dashboard')

/** `path` is the page path without the language: "/b2b/children/abc". */
export function resolvePageTitle(path: string, opts: PageTitleOptions): PageTitle {
  const clean = path.split('?')[0].replace(/\/+$/, '')
  let best: { length: number; title: Spec } | null = null
  for (const [prefix, title] of TITLES) {
    const matches = clean === prefix || clean.startsWith(`${prefix}/`)
    if (matches && (!best || prefix.length > best.length)) best = { length: prefix.length, title }
  }
  if (!best) return DASHBOARD
  return typeof best.title === 'function' ? best.title(opts) : best.title
}
