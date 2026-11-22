'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { Check, Copy, Loader2, Repeat, X } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'

interface TransferOrganizationModalProps {
  orgId: string
  orgName: string
  onClose: () => void
}

type Transfer = { code: string; expiresAt: string } | null

export function TransferOrganizationModal({
  orgId,
  orgName,
  onClose,
}: TransferOrganizationModalProps) {
  const t = useTranslations('b2b.pages.transferOrg')
  const locale = useLocale()
  const [transfer, setTransfer] = useState<Transfer>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    apiClient
      .getOrgTransfer(orgId)
      .then((res) => active && setTransfer(res.transfer))
      .catch(() => active && setError(t('loadError')))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [orgId, t])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true)
      setError('')
      try {
        await action()
      } catch {
        setError(t('actionError'))
      } finally {
        setBusy(false)
      }
    },
    [t]
  )

  const handleCreate = () =>
    run(async () => setTransfer((await apiClient.createOrgTransfer(orgId)).transfer))

  const handleCancel = () =>
    run(async () => {
      await apiClient.cancelOrgTransfer(orgId)
      setTransfer(null)
    })

  const handleCopy = async () => {
    if (!transfer) return
    try {
      await navigator.clipboard.writeText(transfer.code)
      setCopied(true)
    } catch {
      window.prompt(t('copyManually'), transfer.code)
    }
  }

  const expires = transfer
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(transfer.expiresAt))
    : ''

  // Rendered into <body>: the dashboard content sits in its own stacking
  // context (`isolate`), which would otherwise leave the sidebar on top.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="transfer-org-title"
        className="bg-white rounded-xl shadow-xl max-w-md w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <Repeat className="w-5 h-5 text-primary-600" />
            <h3 id="transfer-org-title" className="text-xl font-bold text-gray-900">
              {t('title')}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
            aria-label={t('close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-gray-600 mb-3">{t('description', { name: orgName })}</p>
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-5">
          {t('warning')}
        </p>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm mb-4">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
          </div>
        ) : transfer ? (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">{t('codeLabel')}</label>
            <div className="flex items-center space-x-2">
              <div className="flex-1 bg-gray-50 border border-gray-300 rounded-lg px-4 py-3">
                <code className="text-2xl font-bold text-gray-900 tracking-wider">
                  {transfer.code}
                </code>
              </div>
              <button
                onClick={handleCopy}
                className="flex items-center justify-center w-12 h-12 bg-primary-100 hover:bg-primary-200 text-primary-700 rounded-lg transition-colors"
                title={t('copy')}
                aria-label={t('copy')}
              >
                {copied ? (
                  <Check className="w-5 h-5 text-green-600" />
                ) : (
                  <Copy className="w-5 h-5" />
                )}
              </button>
            </div>
            <p className="mt-2 text-xs text-gray-500">{t('expires', { date: expires })}</p>
            <p className="mt-3 text-sm text-gray-600">{t('howTo')}</p>

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                onClick={handleCancel}
                disabled={busy}
                className="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
              >
                {t('cancelCode')}
              </button>
              <button
                onClick={handleCreate}
                disabled={busy}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                {t('newCode')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            <button
              onClick={handleCreate}
              disabled={busy}
              className="flex items-center gap-2 px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? t('creating') : t('create')}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
