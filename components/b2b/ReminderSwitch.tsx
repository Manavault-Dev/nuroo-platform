'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { BellRing, Loader2 } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'

/**
 * Automatic payment reminders: on by default, and the organization can turn them off
 * (some centers prefer to call parents themselves).
 */
export function ReminderSwitch({ orgId }: { orgId: string }) {
  const t = useTranslations('b2b.pages.finance.reminders')
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiClient
      .getBillingReminders(orgId)
      .then((res) => !cancelled && setEnabled(res.enabled))
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [orgId])

  const toggle = async () => {
    if (enabled === null || saving) return
    const next = !enabled
    setSaving(true)
    setFailed(false)
    setEnabled(next) // show it at once
    try {
      await apiClient.setBillingReminders(orgId, next)
    } catch {
      setEnabled(!next) // it did not go through: put it back
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-labelledby="reminders-title"
      className="mb-6 flex items-start gap-4 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm"
    >
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50">
        <BellRing className="h-4 w-4 text-primary-600" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="reminders-title" className="text-base font-bold text-gray-900">
          {t('title')}
        </h2>
        <p className="mt-0.5 text-sm text-gray-500">{t('detail')}</p>
        {failed && (
          <p role="alert" className="mt-1 text-sm text-rose-600">
            {t('failed')}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled === true}
        aria-labelledby="reminders-title"
        disabled={enabled === null || saving}
        onClick={() => void toggle()}
        className={`relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:opacity-60 ${
          enabled ? 'bg-primary-600' : 'bg-gray-300'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
            enabled ? 'translate-x-[22px]' : 'translate-x-0.5'
          }`}
        />
        {enabled === null && (
          <Loader2 className="absolute inset-0 m-auto h-3.5 w-3.5 animate-spin text-gray-500" />
        )}
        <span className="sr-only">{enabled ? t('on') : t('off')}</span>
      </button>
    </section>
  )
}
