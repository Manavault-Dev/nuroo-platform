'use client'

import { useCallback, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Check, Copy, Link2, Loader2, MessageCircle, QrCode, RefreshCw } from 'lucide-react'

import { useAlert } from '@/components/ui/AlertDialog'
import { ChildInviteQr } from '@/components/b2b/ChildInviteQr'
import { Analytics } from '@/lib/analytics'
import { ApiError, apiClient } from '@/lib/b2b/api'
import { formatDay } from '@/lib/b2b/expenseForm'
import { inviteDate, parentAccessState } from '@/lib/b2b/parentAccess'

interface Props {
  orgId: string
  childId: string
  childName: string
  isAdmin: boolean
  /** A parent got access (or had it already): reload the profile. */
  onChanged: () => Promise<void>
}

type Invite = Awaited<ReturnType<typeof apiClient.getChildInvite>>['invite']

const button =
  'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-50'
const primary = `${button} bg-primary-600 text-white hover:bg-primary-700`
const secondary = `${button} bg-gray-100 text-gray-700 hover:bg-gray-200`

/** Invite the parent of this child, or send the invitation again. */
export function ParentAccessCard({ orgId, childId, childName, isAdmin, onChanged }: Props) {
  const t = useTranslations('b2b.pages.childProfile')
  const locale = useLocale()
  const { alert, confirm } = useAlert()
  const [invite, setInvite] = useState<Invite>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showQr, setShowQr] = useState(false)

  const load = useCallback(async () => {
    try {
      setInvite((await apiClient.getChildInvite(orgId, childId)).invite)
      setLoadFailed(false)
    } catch {
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
  }, [orgId, childId])

  useEffect(() => {
    void load()
  }, [load])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        alert(t('access.alreadyConnected'))
        await onChanged()
        return
      }
      alert(err instanceof Error ? err.message : t('failed'), { type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const createLink = () =>
    run(async () => {
      await apiClient.createChildInvite(orgId, childId)
      Analytics.organizationParentInviteCreated({ source: 'child_profile' })
      setShowQr(false)
      await load()
    })

  const renewLink = async () => {
    if (await confirm(t('access.newLinkConfirm'))) await createLink()
  }

  const review = async (approve: boolean) => {
    if (approve && !(await confirm(t('access.approveConfirm')))) return
    await run(async () => {
      await apiClient.reviewChildInviteClaim(orgId, childId, approve)
      await load()
      if (approve) await onChanged()
    })
  }

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('access.copyManually'), link)
    }
  }

  const sendToWhatsApp = (link: string) => {
    const text = t('access.shareMessage', { childName, link })
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const state = parentAccessState(invite)
  const created = inviteDate(invite?.createdAt)

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-gray-900">
        <Link2 className="h-5 w-5 text-teal-600" aria-hidden="true" />
        {t('access.title')}
      </h2>

      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden="true" />
      ) : loadFailed ? (
        <p className="text-sm text-red-700">
          {t('failed')}{' '}
          <button type="button" onClick={() => load()} className="font-semibold underline">
            {t('retry')}
          </button>
        </p>
      ) : state === 'none' ? (
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold text-gray-900">{t('access.none')}</p>
            <p className="mt-0.5 text-sm text-gray-500">
              {t(isAdmin ? 'access.noneHint' : 'access.askAdmin')}
            </p>
          </div>
          {isAdmin && (
            <button type="button" onClick={createLink} disabled={busy} className={primary}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {t('access.create')}
            </button>
          )}
        </div>
      ) : state === 'review' ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
            <p className="font-semibold text-amber-900">{t('access.review')}</p>
            <p className="text-amber-800">{t('access.reviewHint')}</p>
          </div>
          {isAdmin ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => review(true)}
                disabled={busy}
                className={primary}
              >
                {t('access.approve')}
              </button>
              <button
                type="button"
                onClick={() => review(false)}
                disabled={busy}
                className={secondary}
              >
                {t('access.reject')}
              </button>
            </div>
          ) : (
            <p className="text-sm text-gray-500">{t('access.reviewWait')}</p>
          )}
        </div>
      ) : (
        invite && (
          <div className="space-y-3">
            <div>
              <p className="text-sm font-semibold text-gray-900">{t('access.ready')}</p>
              {created && (
                <p className="mt-0.5 text-xs text-gray-500">
                  {t('access.created', { date: formatDay(toIsoDay(created), locale) })}
                </p>
              )}
            </div>
            <input
              readOnly
              value={invite.link}
              aria-label={t('access.linkLabel')}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full max-w-xl rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-primary-700"
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => copy(invite.link)} className={primary}>
                {copied ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {t(copied ? 'access.copied' : 'access.copy')}
              </button>
              <button
                type="button"
                onClick={() => sendToWhatsApp(invite.link)}
                className={secondary}
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                {t('access.whatsapp')}
              </button>
              <button
                type="button"
                onClick={() => setShowQr((shown) => !shown)}
                aria-expanded={showQr}
                className={secondary}
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                {t(showQr ? 'access.hideQr' : 'access.showQr')}
              </button>
              {isAdmin && (
                <button type="button" onClick={renewLink} disabled={busy} className={secondary}>
                  <RefreshCw
                    className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {t('access.newLink')}
                </button>
              )}
            </div>
            {showQr && <ChildInviteQr link={invite.link} />}
          </div>
        )
      )}
    </section>
  )
}

/** The calendar day on this computer, as `formatDay` expects it. */
const toIsoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
