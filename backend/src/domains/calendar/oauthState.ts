/**
 * The `state` that goes to Google and comes back says whose account the calendar is for.
 * It is signed so that only a connection this server started is accepted.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

const MAX_AGE_MS = 10 * 60 * 1000

export interface OAuthState {
  uid: string
  role: string
  ts: number
}

function signature(payload: string): Buffer {
  const secret =
    process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_SECRET
  if (!secret) throw new Error('Google OAuth not configured')
  return createHmac('sha256', secret).update(`calendar-state:${payload}`).digest()
}

export function signState(state: OAuthState): string {
  const payload = Buffer.from(JSON.stringify(state)).toString('base64url')
  return `${payload}.${signature(payload).toString('base64url')}`
}

/** Null when the state was not signed here, was changed, or is older than ten minutes. */
export function readState(state: string): OAuthState | null {
  try {
    const [payload, given] = state.split('.')
    const expected = signature(payload)
    const actual = Buffer.from(given ?? '', 'base64url')
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null

    const read = JSON.parse(Buffer.from(payload, 'base64url').toString()) as OAuthState
    if (!read.uid || !(Date.now() - read.ts <= MAX_AGE_MS)) return null
    return read
  } catch {
    return null
  }
}
