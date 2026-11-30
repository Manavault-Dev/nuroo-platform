'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { X, Loader2, Check, Copy, UserPlus } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import { Analytics } from '@/lib/analytics'

type Gender = '' | 'male' | 'female' | 'other'

interface AddChildModalProps {
  isOpen: boolean
  onClose: () => void
  orgId: string
  /** Called after a child was created, so the caller can refresh its list. */
  onCreated: () => void
}

interface Result {
  name: string
  link: string | null
  inviteFailed: boolean
}

const inputClass =
  'w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 placeholder:text-gray-400'

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function AddChildModal({ isOpen, onClose, orgId, onCreated }: AddChildModalProps) {
  const t = useTranslations('b2b.pages.children.addChild')

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [gender, setGender] = useState<Gender>('')
  const [createInvite, setCreateInvite] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [copied, setCopied] = useState(false)

  if (!isOpen) return null

  const resetForm = () => {
    setFirstName('')
    setLastName('')
    setDateOfBirth('')
    setGender('')
    setCreateInvite(true)
    setError(null)
    setResult(null)
    setCopied(false)
  }

  const handleClose = () => {
    if (submitting) return
    resetForm()
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return

    const first = firstName.trim()
    if (!first) {
      setError(t('firstNameRequired'))
      return
    }
    if (dateOfBirth && dateOfBirth > todayIso()) {
      setError(t('futureDate'))
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const { child } = await apiClient.createChild(orgId, {
        firstName: first,
        lastName: lastName.trim() || undefined,
        dateOfBirth: dateOfBirth || undefined,
        gender: gender || undefined,
      })
      Analytics.organizationChildAdded({ source: 'add_child_modal' })
      onCreated()

      let link: string | null = null
      let inviteFailed = false
      if (createInvite) {
        try {
          const invite = await apiClient.createChildInvite(orgId, child.id)
          link = invite.link
          Analytics.organizationParentInviteCreated({ source: 'add_child_modal' })
        } catch {
          // The child exists now; only the invitation failed and can be re-created
          // from the Invitations page, so do not present this as a failed add.
          inviteFailed = true
        }
      }
      setResult({ name: child.name, link, inviteFailed })
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t('failed'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopy = async () => {
    if (!result?.link) return
    try {
      await navigator.clipboard.writeText(result.link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard not available — the link is still shown and selectable */
    }
  }

  // Rendered into <body>: the dashboard's <main> is its own stacking context (z-0),
  // which would otherwise leave the top bar and sidebar bright above the backdrop.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-child-title"
        className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 id="add-child-title" className="text-base font-bold text-gray-900">
            {result ? t('successTitle') : t('title')}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('close')}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-full bg-emerald-50 flex items-center justify-center shrink-0">
                  <Check className="w-5 h-5 text-emerald-600" />
                </span>
                <p className="text-sm text-gray-700">{t('successBody', { name: result.name })}</p>
              </div>

              {result.link && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-gray-500">{t('inviteLinkLabel')}</p>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={result.link}
                      onFocus={(e) => e.currentTarget.select()}
                      className={`${inputClass} text-primary-700`}
                    />
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium bg-primary-50 text-primary-700 rounded-xl hover:bg-primary-100 shrink-0"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied ? t('copied') : t('copyLink')}
                    </button>
                  </div>
                  <p className="text-xs text-gray-400">{t('inviteLinkHint')}</p>
                </div>
              )}

              {result.inviteFailed && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg px-4 py-3">
                  {t('inviteFailed')}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-lg"
              >
                {t('addAnother')}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700"
              >
                {t('done')}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <p className="text-sm text-gray-500">{t('subtitle')}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-child-first-name"
                    className="block text-xs font-medium text-gray-600 mb-1"
                  >
                    {t('firstName')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="add-child-first-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder={t('firstNamePlaceholder')}
                    maxLength={80}
                    autoFocus
                    autoComplete="off"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="add-child-last-name"
                    className="block text-xs font-medium text-gray-600 mb-1"
                  >
                    {t('lastName')}
                  </label>
                  <input
                    id="add-child-last-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder={t('lastNamePlaceholder')}
                    maxLength={80}
                    autoComplete="off"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-child-dob"
                    className="block text-xs font-medium text-gray-600 mb-1"
                  >
                    {t('dateOfBirth')}
                  </label>
                  <input
                    id="add-child-dob"
                    type="date"
                    value={dateOfBirth}
                    max={todayIso()}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="add-child-gender"
                    className="block text-xs font-medium text-gray-600 mb-1"
                  >
                    {t('gender')}
                  </label>
                  <select
                    id="add-child-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className={inputClass}
                  >
                    <option value="">{t('genderUnset')}</option>
                    <option value="male">{t('genderMale')}</option>
                    <option value="female">{t('genderFemale')}</option>
                    <option value="other">{t('genderOther')}</option>
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-3 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createInvite}
                  onChange={(e) => setCreateInvite(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span>
                  <span className="block text-sm font-medium text-gray-800">
                    {t('createInvite')}
                  </span>
                  <span className="block text-xs text-gray-500 mt-0.5">
                    {t('createInviteHint')}
                  </span>
                </span>
              </label>

              {error && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3"
                >
                  {error}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-lg disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={submitting || !firstName.trim()}
                className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                {submitting ? t('submitting') : t('submit')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  )
}
