import { API_BASE_URL } from '@/lib/b2b/api/core'

/** What the forgot-password screen should tell the person. */
export type PasswordResetOutcome = 'sent' | 'too_many' | 'failed'

const EMAIL_LANGS = ['ru', 'en', 'ky'] as const

/**
 * Asks the backend to email a password-reset link. The backend answers 200
 * whether or not the account exists (it never reveals that), so 200 means
 * "sent". Anything else is reported — the screen must not say "check your
 * inbox" when nothing was sent.
 */
export async function requestPasswordReset(
  email: string,
  locale: string
): Promise<PasswordResetOutcome> {
  const lang = (EMAIL_LANGS as readonly string[]).includes(locale) ? locale : 'ru'
  try {
    const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), lang }),
    })
    if (res.ok) return 'sent'
    return res.status === 429 ? 'too_many' : 'failed'
  } catch {
    return 'failed'
  }
}
