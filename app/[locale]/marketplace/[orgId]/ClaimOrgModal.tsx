'use client'

import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X } from 'lucide-react'
import { useTranslations } from 'next-intl'

export interface ClaimContact {
  contactName: string
  contactPhone: string
  note?: string
}

interface ClaimOrgModalProps {
  defaultName?: string
  submitting: boolean
  /** Shown inside the form when the last submit failed. */
  error?: string | null
  onSubmit: (data: ClaimContact) => void
  onClose: () => void
}

const PHONE_CHARS = /^[+\d\s\-().]+$/

function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  return PHONE_CHARS.test(value) && digits.length >= 6 && value.length <= 50
}

/**
 * "Connect this organization" form. Collects who is asking and how to reach
 * them, so the Nuroo team can call back before granting management access.
 */
export function ClaimOrgModal({
  defaultName = '',
  submitting,
  error,
  onSubmit,
  onClose,
}: ClaimOrgModalProps) {
  const t = useTranslations('marketplace.orgPage')
  const [name, setName] = useState(defaultName)
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({})

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return

    const next: { name?: string; phone?: string } = {}
    if (!name.trim()) next.name = t('claimNameRequired')
    if (!isValidPhone(phone.trim())) next.phone = t('claimPhoneInvalid')
    setErrors(next)
    if (next.name || next.phone) return

    onSubmit({
      contactName: name.trim(),
      contactPhone: phone.trim(),
      note: note.trim() || undefined,
    })
  }

  const inputClass =
    'w-full rounded-xl border bg-white dark:bg-gray-950 px-3 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500'

  // Rendered into <body> so no ancestor stacking context can clip the dialog.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="claim-org-title"
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 mb-2">
          <h2 id="claim-org-title" className="text-lg font-bold text-gray-900 dark:text-white">
            {t('claimFormTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('claimCancel')}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">{t('claimFormIntro')}</p>

        <label className="block mb-3">
          <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            {t('claimNameLabel')}
          </span>
          <input
            id="claim-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            maxLength={200}
            className={`${inputClass} ${errors.name ? 'border-red-400' : 'border-gray-300 dark:border-gray-700'}`}
          />
          {errors.name && <span className="block text-xs text-red-600 mt-1">{errors.name}</span>}
        </label>

        <label className="block mb-3">
          <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            {t('claimPhoneLabel')}
          </span>
          <input
            id="claim-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoComplete="tel"
            maxLength={50}
            placeholder="+996 ___ ___ ___"
            className={`${inputClass} ${errors.phone ? 'border-red-400' : 'border-gray-300 dark:border-gray-700'}`}
          />
          {errors.phone && <span className="block text-xs text-red-600 mt-1">{errors.phone}</span>}
        </label>

        <label className="block mb-4">
          <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            {t('claimNoteLabel')}
          </span>
          <textarea
            id="claim-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={t('claimNotePlaceholder')}
            className={`${inputClass} border-gray-300 dark:border-gray-700`}
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600 mb-3">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            {t('claimCancel')}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold disabled:opacity-60 flex items-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? t('claimSubmitting') : t('claimSend')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
