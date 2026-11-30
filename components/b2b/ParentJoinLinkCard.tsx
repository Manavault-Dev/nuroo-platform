'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useTranslations } from 'next-intl'
import { Check, Copy, Download, Loader2, MessageCircle, QrCode, RefreshCw } from 'lucide-react'
import { apiClient, type ParentJoinLinkView } from '@/lib/b2b/api'
import { Analytics } from '@/lib/analytics'
import { useAlert } from '@/components/ui/AlertDialog'

function Toggle({
  checked,
  onChange,
  disabled,
  label,
  hint,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
  label: string
  hint: string
}) {
  return (
    <label className="flex items-start justify-between gap-4 py-3 cursor-pointer">
      <span>
        <span className="block text-sm font-medium text-gray-800">{label}</span>
        <span className="block text-xs text-gray-500 mt-0.5">{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-gray-300 transition-colors checked:bg-primary-600 disabled:opacity-50 relative before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform before:content-[''] checked:before:translate-x-4"
      />
    </label>
  )
}

/**
 * The one link a specialist posts in the parents' WhatsApp group. Parents who open
 * it connect to the organization on their own; this card shows the link, shares it,
 * and lets an admin switch it off or ask to confirm every parent by hand.
 */
export function ParentJoinLinkCard({
  orgId,
  orgName,
  isAdmin,
  view,
  onChanged,
}: {
  orgId: string
  orgName: string
  isAdmin: boolean
  /** undefined while loading. */
  view: ParentJoinLinkView | undefined
  onChanged: (next: ParentJoinLinkView) => void
}) {
  const t = useTranslations('b2b.pages.invites.joinLink')
  const { alert, confirm } = useAlert()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const [qr, setQr] = useState<string | null>(null)

  const link = view?.link ?? null

  useEffect(() => {
    if (!showQr || !link) return
    let cancelled = false
    QRCode.toDataURL(link.url, { width: 320, margin: 2 })
      .then((url) => !cancelled && setQr(url))
      .catch(() => !cancelled && setQr(null))
    return () => {
      cancelled = true
    }
  }, [showQr, link])

  const run = async (action: () => Promise<ParentJoinLinkView>) => {
    setBusy(true)
    try {
      onChanged(await action())
    } catch (err) {
      alert(err instanceof Error ? err.message : t('failed'), { type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const handleCopy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
      Analytics.organizationJoinLinkShared({ method: 'copy' })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('copyManually'), link.url)
    }
  }

  const handleWhatsApp = () => {
    if (!link) return
    Analytics.organizationJoinLinkShared({ method: 'whatsapp' })
    const text = t('shareMessage', { orgName, url: link.url })
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const handleRotate = async () => {
    if (!(await confirm(t('rotateConfirm')))) return
    setShowQr(false)
    setQr(null)
    await run(() => apiClient.rotateParentJoinLink(orgId))
  }

  return (
    <section className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 sm:p-6">
      <h3 className="text-base font-semibold text-gray-900">{t('title')}</h3>
      <p className="text-sm text-gray-500 mt-1">{t('subtitle')}</p>

      {!view ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
        </div>
      ) : !link ? (
        <div className="mt-4">
          <button
            onClick={() => void run(() => apiClient.createParentJoinLink(orgId))}
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('create')}
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {!link.enabled && (
            <div
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
            >
              {t('disabledNotice')}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              readOnly
              value={link.url}
              aria-label={t('linkLabel')}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 px-3 py-2.5 border border-gray-200 rounded-lg text-sm text-gray-700 bg-gray-50"
            />
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-primary-700 bg-primary-50 rounded-lg hover:bg-primary-100 shrink-0"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? t('copied') : t('copy')}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleWhatsApp}
              disabled={!link.enabled}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              <MessageCircle className="w-4 h-4" />
              {t('shareWhatsApp')}
            </button>
            <button
              onClick={() => {
                if (!showQr) Analytics.organizationJoinLinkShared({ method: 'qr' })
                setShowQr((v) => !v)
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              <QrCode className="w-4 h-4" />
              {showQr ? t('hideQr') : t('showQr')}
            </button>
          </div>

          {showQr && qr && (
            <div className="flex flex-col items-start gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qr}
                alt={t('qrAlt')}
                width={160}
                height={160}
                className="rounded-lg border"
              />
              <a
                href={qr}
                download="nuroo-parent-link.png"
                className="inline-flex items-center gap-1.5 text-sm text-primary-600 hover:underline"
              >
                <Download className="w-4 h-4" />
                {t('downloadQr')}
              </a>
              <p className="text-xs text-gray-500">{t('qrHint')}</p>
            </div>
          )}

          <ol className="rounded-lg bg-gray-50 border border-gray-100 px-4 py-3 text-xs text-gray-600 space-y-1 list-decimal list-inside">
            <li>{t('step1')}</li>
            <li>{t('step2')}</li>
            <li>{link.requireApproval ? t('step3Manual') : t('step3Auto')}</li>
          </ol>

          {isAdmin && (
            <div className="divide-y divide-gray-100 border-t border-gray-100 pt-1">
              <Toggle
                checked={link.requireApproval}
                disabled={busy}
                onChange={(requireApproval) =>
                  void run(() => apiClient.updateParentJoinLink(orgId, { requireApproval }))
                }
                label={t('requireApproval')}
                hint={t('requireApprovalHint')}
              />
              <Toggle
                checked={link.enabled}
                disabled={busy}
                onChange={(enabled) =>
                  void run(() => apiClient.updateParentJoinLink(orgId, { enabled }))
                }
                label={t('enabled')}
                hint={t('enabledHint')}
              />
              <div className="pt-3">
                <button
                  onClick={handleRotate}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-red-600 disabled:opacity-50"
                >
                  <RefreshCw className="w-4 h-4" />
                  {t('rotate')}
                </button>
                <p className="text-xs text-gray-400 mt-1">{t('rotateHint')}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
