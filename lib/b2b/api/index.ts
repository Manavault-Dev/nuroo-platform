/**
 * The API client of the organization cabinet.
 *
 * One ApiCore (token, request, cache) plus one mixin per area of the product. Pages keep calling
 * `apiClient.getChildren(...)`; the code behind it lives in domains/<area>.ts.
 */
import { ApiCore } from './core'
import { withAccountApi } from './domains/account'
import { withFinanceApi } from './domains/finance'
import { withExpensesApi } from './domains/expenses'
import { withChildrenApi } from './domains/children'
import { withChildProfileApi } from './domains/childProfile'
import { withOrganizationApi } from './domains/organization'
import { withNewsApi } from './domains/news'
import { withGroupsApi } from './domains/groups'
import { withAdminApi } from './domains/admin'
import { withContentApi } from './domains/content'
import { withCrmApi } from './domains/crm'
import { withFeedApi } from './domains/feed'
import { withBookingsApi } from './domains/bookings'
import { withCohortsApi } from './domains/cohorts'
import { withCoursesApi } from './domains/courses'

export { ApiError } from './core'
export * from './types/children'
export * from './types/organization'
export * from './types/crm'
export * from './types/finance'
export * from './types/expenses'
export * from './types/childProfile'
export * from './types/feed'
export * from './types/content'

const Composed = withAccountApi(
  withFinanceApi(
    withExpensesApi(
      withChildProfileApi(
        withChildrenApi(
          withOrganizationApi(
            withNewsApi(
              withGroupsApi(
                withAdminApi(
                  withContentApi(
                    withCrmApi(
                      withFeedApi(withBookingsApi(withCohortsApi(withCoursesApi(ApiCore))))
                    )
                  )
                )
              )
            )
          )
        )
      )
    )
  )
)

export class ApiClient extends Composed {}

export const apiClient = new ApiClient()
