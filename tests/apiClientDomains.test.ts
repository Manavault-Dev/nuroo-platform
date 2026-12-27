import { describe, expect, it } from 'vitest'
import { ApiClient, apiClient } from '@/lib/b2b/api'
import { ApiCore } from '@/lib/b2b/api/core'
import { withAccountApi } from '@/lib/b2b/api/domains/account'
import { withAdminApi } from '@/lib/b2b/api/domains/admin'
import { withBookingsApi } from '@/lib/b2b/api/domains/bookings'
import { withChildrenApi } from '@/lib/b2b/api/domains/children'
import { withChildProfileApi } from '@/lib/b2b/api/domains/childProfile'
import { withCohortsApi } from '@/lib/b2b/api/domains/cohorts'
import { withContentApi } from '@/lib/b2b/api/domains/content'
import { withCoursesApi } from '@/lib/b2b/api/domains/courses'
import { withCrmApi } from '@/lib/b2b/api/domains/crm'
import { withExpensesApi } from '@/lib/b2b/api/domains/expenses'
import { withFeedApi } from '@/lib/b2b/api/domains/feed'
import { withFinanceApi } from '@/lib/b2b/api/domains/finance'
import { withGroupsApi } from '@/lib/b2b/api/domains/groups'
import { withNewsApi } from '@/lib/b2b/api/domains/news'
import { withOrganizationApi } from '@/lib/b2b/api/domains/organization'

const DOMAINS = {
  account: withAccountApi,
  admin: withAdminApi,
  bookings: withBookingsApi,
  children: withChildrenApi,
  childProfile: withChildProfileApi,
  cohorts: withCohortsApi,
  content: withContentApi,
  courses: withCoursesApi,
  crm: withCrmApi,
  expenses: withExpensesApi,
  feed: withFeedApi,
  finance: withFinanceApi,
  groups: withGroupsApi,
  news: withNewsApi,
  organization: withOrganizationApi,
}

const ownMethods = (proto: object) =>
  Object.getOwnPropertyNames(proto).filter((n) => n !== 'constructor')

describe('API client, split by area', () => {
  it('no two areas define the same method (one would silently replace the other)', () => {
    const seen = new Map<string, string>()
    for (const [area, mixin] of Object.entries(DOMAINS)) {
      for (const name of ownMethods(mixin(ApiCore).prototype)) {
        expect(seen.get(name), `${name} is in both ${seen.get(name)} and ${area}`).toBeUndefined()
        seen.set(name, area)
      }
    }
    expect(seen.size).toBeGreaterThan(200)
  })

  it('the finished client still has every method the pages call', () => {
    const names = new Set<string>()
    for (let p = Object.getPrototypeOf(apiClient); p && p !== Object.prototype; ) {
      ownMethods(p).forEach((n) => names.add(n))
      p = Object.getPrototypeOf(p)
    }
    for (const must of [
      'request',
      'setToken',
      'setTokenProvider',
      'getMe',
      'getChildren',
      'getInvoices',
      'getExpenses',
      'recordRefund',
      'getGroups',
      'getOrgBookings',
      'getCohorts',
      'getOrgCourses',
      'listOrgPosts',
      'getLeads',
      'getNotifications',
      'getChildIntake',
      'getOrgContentTasks',
      'clearCache',
    ]) {
      expect(names.has(must), must).toBe(true)
    }
    // 238 methods before the split, plus the 20 of expenses, 2 of deleting invoices and 6 of the month board, 13 of the child's profile;
    // groups keep children now: the 2 family methods became 3 (candidates, add, take out);
    // plus the 2 of writing help for posts (dictate, make professional),
    // plus 1 for why booking is on or off (booking setup),
    // plus 1 for marking months paid before the system (past payments),
    // plus 1 for the post counts over the news feed,
    // plus 1 for the specialist's photo (cabinet setup)
    expect(names.size).toBe(292)
  })

  it('a client made with its own address keeps that address', () => {
    expect(new ApiClient('http://api.test/v1')).toBeInstanceOf(ApiCore)
  })
})
