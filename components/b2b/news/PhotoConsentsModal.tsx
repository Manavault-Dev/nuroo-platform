'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { Loader2, Search, ShieldCheck, X } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import type { PhotoConsentChild } from '@/lib/b2b/orgPosts'

interface Props {
  orgId: string
  onClose: () => void
  /** reports the new count so the caller can refresh its photo check */
  onChanged?: () => void
}

/** Where an admin records which families agreed to photos of their child. */
export function PhotoConsentsModal({ orgId, onClose, onChanged }: Props) {
  const t = useTranslations('b2b.pages.news')
  const locale = useLocale()

  const [children, setChildren] = useState<PhotoConsentChild[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      setChildren((await apiClient.listPhotoConsents(orgId)).children)
    } catch {
      setFailed(true)
    }
  }, [orgId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const toggle = async (child: PhotoConsentChild) => {
    const next = !child.granted
    setError(null)
    setSaving((s) => new Set(s).add(child.id))
    // Show the change at once; take it back if the server says no.
    setChildren(
      (list) => list?.map((c) => (c.id === child.id ? { ...c, granted: next } : c)) ?? list
    )
    try {
      await apiClient.setPhotoConsent(orgId, child.id, next)
      onChanged?.()
    } catch (e) {
      setChildren(
        (list) => list?.map((c) => (c.id === child.id ? { ...c, granted: !next } : c)) ?? list
      )
      setError(e instanceof Error && e.message ? e.message : t('errorGeneric'))
    } finally {
      setSaving((s) => {
        const copy = new Set(s)
        copy.delete(child.id)
        return copy
      })
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (children ?? []).filter((c) => !q || c.name.toLowerCase().includes(q))
  }, [children, query])
  const granted = (children ?? []).filter((c) => c.granted).length

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-consents-title"
        className="relative w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col"
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3 border-b border-gray-100">
          <div>
            <h2
              id="photo-consents-title"
              className="flex items-center gap-2 text-lg font-semibold text-gray-900"
            >
              <ShieldCheck className="w-5 h-5 text-primary-600" aria-hidden="true" />
              {t('consentsTitle')}
            </h2>
            {children && (
              <p className="mt-0.5 text-sm text-gray-500 tabular-nums">
                {t('consentsSummary', { granted, total: children.length })}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="p-2 -mr-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 overflow-y-auto space-y-4">
          <p className="text-xs leading-relaxed text-gray-500">{t('consentsIntro')}</p>

          {children === null && !failed && (
            <div className="flex justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-gray-400" aria-label={t('loading')} />
            </div>
          )}

          {failed && (
            <div role="alert" className="rounded-xl bg-red-50 p-4 text-center">
              <p className="text-sm text-red-700">{t('consentsLoadFailed')}</p>
              <button
                type="button"
                onClick={() => void load()}
                className="mt-2 px-3 py-1.5 text-sm font-medium rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50"
              >
                {t('retry')}
              </button>
            </div>
          )}

          {children && children.length > 0 && (
            <>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <label htmlFor="consents-search" className="sr-only">
                  {t('consentsSearch')}
                </label>
                <input
                  id="consents-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('consentsSearch')}
                  className="w-full border border-gray-200 rounded-xl pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              <ul className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
                {visible.map((child) => (
                  <li key={child.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{child.name}</p>
                      {child.granted && child.recordedAt && (
                        <p className="text-xs text-gray-400">
                          {t('consentRecorded', {
                            date: new Intl.DateTimeFormat(locale, {
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            }).format(new Date(child.recordedAt)),
                          })}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={child.granted}
                      aria-label={`${child.name}: ${child.granted ? t('consentYes') : t('consentNo')}`}
                      disabled={saving.has(child.id)}
                      onClick={() => void toggle(child)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                        child.granted ? 'bg-green-500' : 'bg-gray-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          child.granted ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </li>
                ))}
                {visible.length === 0 && (
                  <li className="px-4 py-6 text-center text-sm text-gray-500">
                    {t('consentsNone')}
                  </li>
                )}
              </ul>
            </>
          )}

          {children && children.length === 0 && (
            <p className="py-6 text-center text-sm text-gray-500">{t('consentsNone')}</p>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
