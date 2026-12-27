'use client'

import { useState } from 'react'
import { Link } from '@/i18n/navigation'
import { CheckCircle2 } from 'lucide-react'
import { useTranslations, useLocale } from 'next-intl'
import { AuthShell } from '@/components/b2b/auth/AuthShell'
import { FieldError, inputClass, LABEL, PRIMARY_BUTTON } from '@/components/b2b/auth/parts'
import { requestPasswordReset } from '@/lib/b2b/passwordReset'

export default function ForgotPasswordPage() {
  const t = useTranslations('forgotPassword')
  const locale = useLocale()

  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!email.trim()) {
      setError(t('enter_email'))
      return
    }

    setLoading(true)
    // Sent by the backend through Resend (branded email that does not land in spam).
    const outcome = await requestPasswordReset(email, locale)
    setLoading(false)
    if (outcome === 'sent') setSent(true)
    else setError(t(outcome === 'too_many' ? 'too_many' : 'send_failed'))
  }

  return (
    <AuthShell
      headline={t('headline')}
      accent={t('accent')}
      lead={t('lead')}
      prompt={t('remembered')}
      linkLabel={t('signIn')}
      linkHref="/b2b/login"
    >
      <Link
        href="/b2b/login"
        className="mb-3 inline-block text-sm font-semibold text-[#35695b] hover:underline"
      >
        ← {t('back_to_signin')}
      </Link>

      {sent ? (
        <div>
          <h1 className="text-2xl font-semibold">{t('check_inbox')}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[#6b736f]">
            {t('email_sent_to')} <span className="font-semibold text-[#0f1614]">{email}</span>
          </p>
          <p className="mt-5 flex items-start gap-2 rounded-2xl border border-[#bcdccf] bg-[#e4efeb] px-4 py-3 text-sm text-[#245446]">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            {t('check_spam')}
          </p>
          <Link href="/b2b/login" className={`mt-5 ${PRIMARY_BUTTON}`}>
            {t('back_to_signin')}
          </Link>
        </div>
      ) : (
        <div>
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[#6b736f]">{t('subtitle')}</p>
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="email" className={LABEL}>
                {t('email_label')}
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass(Boolean(error))}
                placeholder="name@mail.com"
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? 'email-error' : undefined}
              />
              <FieldError id="email-error">{error}</FieldError>
            </div>
            <button type="submit" disabled={loading} className={PRIMARY_BUTTON}>
              {loading ? t('sending') : t('send_button')}
            </button>
          </form>
        </div>
      )}
    </AuthShell>
  )
}
