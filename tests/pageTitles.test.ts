import { describe, it, expect } from 'vitest'
import { resolvePageTitle } from '@/lib/b2b/pageTitles'

const admin = { isOrgAdmin: true }
const staff = { isOrgAdmin: false }

describe('the title in the top bar', () => {
  it('is Home for the dashboard and for anything unknown', () => {
    expect(resolvePageTitle('/b2b', admin)).toEqual({ source: 'header', key: 'dashboard' })
    expect(resolvePageTitle('/b2b/', admin)).toEqual({ source: 'header', key: 'dashboard' })
    expect(resolvePageTitle('/b2b/something-new', admin)).toEqual({
      source: 'header',
      key: 'dashboard',
    })
  })

  it('names the sections the menu has, as the menu does', () => {
    expect(resolvePageTitle('/b2b/children', admin)).toEqual({ source: 'header', key: 'children' })
    expect(resolvePageTitle('/b2b/news', admin)).toEqual({ source: 'header', key: 'news' })
    expect(resolvePageTitle('/b2b/bookings', admin)).toEqual({
      source: 'sidebar',
      key: 'bookingsAndLeads',
    })
    expect(resolvePageTitle('/b2b/bookings', staff)).toEqual({ source: 'sidebar', key: 'bookings' })
    expect(resolvePageTitle('/b2b/branches', admin)).toEqual({ source: 'sidebar', key: 'branches' })
    expect(resolvePageTitle('/b2b/events', admin)).toEqual({ source: 'sidebar', key: 'events' })
    expect(resolvePageTitle('/b2b/courses', admin)).toEqual({ source: 'sidebar', key: 'courses' })
    expect(resolvePageTitle('/b2b/leads', admin)).toEqual({
      source: 'sidebar',
      key: 'bookingsAndLeads',
    })
  })

  it('keeps the section for pages inside it', () => {
    expect(resolvePageTitle('/b2b/children/abc123', admin)).toEqual({
      source: 'header',
      key: 'children',
    })
    expect(resolvePageTitle('/b2b/courses/new', admin)).toEqual({
      source: 'sidebar',
      key: 'courses',
    })
    expect(resolvePageTitle('/b2b/settings/privacy', admin)).toEqual({
      source: 'header',
      key: 'settings',
    })
    expect(resolvePageTitle('/b2b/notifications/preferences', admin)).toEqual({
      source: 'header',
      key: 'notifications',
    })
    expect(resolvePageTitle('/b2b/billing/success', admin)).toEqual({
      source: 'sidebar',
      key: 'billing',
    })
  })

  it('finance and attendance are each called by their own name', () => {
    expect(resolvePageTitle('/b2b/finance', admin)).toEqual({ source: 'sidebar', key: 'finance' })
    expect(resolvePageTitle('/b2b/attendance', staff)).toEqual({
      source: 'sidebar',
      key: 'attendance',
    })
    expect(resolvePageTitle('/b2b/attendance', admin)).toEqual({
      source: 'sidebar',
      key: 'attendance',
    })
  })

  it('gives each platform-admin page its own name, not one for all', () => {
    expect(resolvePageTitle('/b2b/admin/pulse', admin)).toEqual({ source: 'text', text: 'Пульс' })
    expect(resolvePageTitle('/b2b/admin/catalog', admin)).toEqual({
      source: 'text',
      text: 'Каталог организаций',
    })
    expect(resolvePageTitle('/b2b/admin/org-claims', admin)).toEqual({
      source: 'text',
      text: 'Заявки на подключение',
    })
    expect(resolvePageTitle('/b2b/admin', admin)).toEqual({ source: 'header', key: 'admin' })
    expect(resolvePageTitle('/b2b/admin/unknown', admin)).toEqual({
      source: 'header',
      key: 'admin',
    })
  })

  it('ignores a query string and a trailing slash', () => {
    expect(resolvePageTitle('/b2b/reports/?orgId=o1', admin)).toEqual({
      source: 'header',
      key: 'reports',
    })
  })

  it('does not mistake a longer name for a section', () => {
    expect(resolvePageTitle('/b2b/childrenx', admin)).toEqual({
      source: 'header',
      key: 'dashboard',
    })
  })
})
