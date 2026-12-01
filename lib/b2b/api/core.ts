import { captureClientException } from '@/lib/sentryClient'

export const API_BASE_URL =
  (typeof window !== 'undefined'
    ? process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101'
    : process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101'
  ).replace(/\/+$/, '') + '/v1'

// Cache entry type
export interface CacheEntry<T> {
  data: T
  timestamp: number
  ttl: number
}

// In-flight request tracking to prevent duplicate requests
export const inFlightRequests = new Map<string, Promise<unknown>>()

// Simple in-memory cache for API responses
export class ApiCache {
  private cache = new Map<string, CacheEntry<unknown>>()

  // Cache TTLs in milliseconds
  private static TTL = {
    profile: 5 * 60 * 1000,
    superAdmin: 5 * 60 * 1000,
    children: 2 * 60 * 1000,
    childDetail: 90 * 1000,
    organizations: 3 * 60 * 1000,
    reports: 3 * 60 * 1000,
    branches: 3 * 60 * 1000,
    notifications: 60 * 1000,
    unreadCount: 60 * 1000,
    content: 5 * 60 * 1000,
    groups: 2 * 60 * 1000,
    assignment: 90 * 1000,
    default: 90 * 1000,
  }

  get<T>(key: string): T | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    const now = Date.now()
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key)
      return null
    }

    return entry.data as T
  }

  set<T>(key: string, data: T, ttlKey?: keyof typeof ApiCache.TTL): void {
    const ttl = ttlKey ? ApiCache.TTL[ttlKey] : ApiCache.TTL.default
    this.cache.set(key, { data, timestamp: Date.now(), ttl })
  }

  invalidate(pattern?: string): void {
    if (!pattern) {
      this.cache.clear()
      inFlightRequests.clear()
      return
    }
    const keys = Array.from(this.cache.keys())
    keys.forEach((key) => {
      if (key.includes(pattern)) {
        this.cache.delete(key)
      }
    })
    const inFlightKeys = Array.from(inFlightRequests.keys())
    inFlightKeys.forEach((key) => {
      if (key.includes(pattern)) {
        inFlightRequests.delete(key)
      }
    })
  }

  // Invalidate on mutations
  invalidateOnMutation(endpoint: string): void {
    if (endpoint.includes('/notes')) {
      this.invalidate('/notes')
    } else if (endpoint.includes('/children')) {
      this.invalidate('/children')
    } else if (endpoint.includes('/invites')) {
      this.invalidate('/invites')
    } else if (endpoint.includes('/organizations')) {
      this.invalidate('/organizations')
    } else if (endpoint.includes('/groups')) {
      this.invalidate('/groups')
    }
  }
}

export const cache = new ApiCache()

export function reportApiError(
  error: unknown,
  endpoint: string,
  options: RequestInit,
  extra?: Record<string, unknown>
) {
  captureClientException(error, {
    tags: {
      surface: 'b2b-api-client',
      method: options.method ?? 'GET',
    },
    extra: {
      endpoint: endpoint.split('?')[0],
      ...extra,
    },
  })
}

export class ApiError extends Error {
  status: number
  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export type ApiCoreCtor = new (...args: any[]) => ApiCore // eslint-disable-line @typescript-eslint/no-explicit-any

// The shared part of the client: the login token, the one place a request is made, and the cache.
export class ApiCore {
  protected baseUrl: string
  protected token: string | null = null
  protected tokenProvider: ((forceRefresh?: boolean) => Promise<string | null>) | null = null

  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl
  }

  setTokenProvider(provider: ((forceRefresh?: boolean) => Promise<string | null>) | null) {
    this.tokenProvider = provider
  }

  setToken(token: string | null) {
    const tokenChanged = this.token !== token
    this.token = token
    if (tokenChanged) {
      cache.invalidate()
    }
  }

  protected async resolveToken(forceRefresh = false) {
    if (!this.tokenProvider) return this.token
    const nextToken = await this.tokenProvider(forceRefresh).catch(() => null)
    if (nextToken && nextToken !== this.token) {
      this.setToken(nextToken)
    }
    return nextToken || this.token
  }

  async request<T>(endpoint: string, options: RequestInit = {}, retryAuth = true): Promise<T> {
    if (!this.token) {
      await this.resolveToken(false)
    }

    const headers = new Headers(options.headers)
    if (options.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (this.token) headers.set('Authorization', `Bearer ${this.token}`)

    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`
    let response: Response
    try {
      // `no-store`: every call here is user-specific. Without it the browser's
      // HTTP cache (keyed by URL only, not by the Authorization header) can
      // answer `GET /me` for a freshly signed-in user with the PREVIOUS
      // user's cached response — the "I switched accounts and it logged me
      // back into the old profile" bug. This client has its own in-memory
      // cache (cleared whenever the token changes) for the speed-up.
      response = await fetch(url, { cache: 'no-store', ...options, headers })
    } catch (error) {
      reportApiError(error, endpoint, options, { failureType: 'network' })
      throw error
    }

    if (response.status === 401 && retryAuth && this.tokenProvider) {
      const previousToken = this.token
      const refreshedToken = await this.resolveToken(true)
      if (refreshedToken && refreshedToken !== previousToken) {
        return this.request<T>(endpoint, options, false)
      }
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
      const apiError = new ApiError(
        error.error || 'API request failed',
        response.status,
        error.code
      )
      if (response.status >= 500) {
        reportApiError(apiError, endpoint, options, {
          failureType: 'http',
          status: response.status,
          code: error.code,
        })
      }
      throw apiError
    }

    return response.json()
  }

  // Cached GET request with deduplication
  protected async cachedRequest<T>(
    endpoint: string,
    cacheKey: string,
    ttlKey?:
      | 'profile'
      | 'superAdmin'
      | 'children'
      | 'childDetail'
      | 'organizations'
      | 'reports'
      | 'branches'
      | 'notifications'
      | 'unreadCount'
      | 'content'
      | 'groups'
      | 'assignment'
      | 'default'
  ): Promise<T> {
    // Check cache first
    const cached = cache.get<T>(cacheKey)
    if (cached) return cached

    // Check for in-flight request to prevent duplicates
    const inFlight = inFlightRequests.get(cacheKey)
    if (inFlight) {
      return inFlight as Promise<T>
    }

    // Make the request
    const requestPromise = this.request<T>(endpoint)
      .then((data) => {
        if (inFlightRequests.get(cacheKey) === requestPromise) {
          cache.set(cacheKey, data, ttlKey)
          inFlightRequests.delete(cacheKey)
        }
        return data
      })
      .catch((error) => {
        if (inFlightRequests.get(cacheKey) === requestPromise) {
          inFlightRequests.delete(cacheKey)
        }
        throw error
      })

    inFlightRequests.set(cacheKey, requestPromise)
    return requestPromise
  }

  // Clear all cache (useful for logout)
  clearCache() {
    cache.invalidate()
  }
}
