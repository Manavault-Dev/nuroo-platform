'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Copy, Loader2, MessageCircle, RefreshCw, UserPlus } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import { Analytics } from '@/lib/analytics'
import { buttonClass } from '@/components/ui/Button'
import { useAlert } from '@/components/ui/AlertDialog'
import { ChildInviteQr } from '@/app/[locale]/(b2b)/b2b/invites/invitesHelpers'

type Invite = NonNullable<Awaited<ReturnType<typeof apiClient.getChildInvite>>['invite']>

interface Props {
  orgId: string
  childId: string
  childName: string
  /** only an administrator answers a claim that waits for confirmation */
  isAdmin: boolean
  /** the parent got connected (a waiting claim was approved): the profile should reload */
  onConnected: () => void
}

/**
 * Getting a child's parent connected, from the child's profile: one button makes the link, and
 * it can be sent, copied or made again at any time, so nobody has to delete the child and add
 * them again to get an invitation.
 */
export function ParentInviteCard({ orgId, childId, childName, isAdmin, onConnected }: Props) {
  const t = useTranslations('b2b.pages.childProfile.invite')
  const { alert, confirm } = useAlert()
  const [invite, setInvite] = useState<Invite | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await apiClient.getChildInvite(orgId, childId)
      setInvite(res.invite)
    } catch {
      setInvite(null)
    } finally {
      setLoading(false)
    }
  }, [orgId, childId])

  useEffect(() => {
    void load()
  }, [load])

  const make = async (again: boolean) => {
    if (again && !(await confirm(t('newConfirm')))) return
    setBusy(true)
    try {
      const { token, link } = await apiClient.createChildInvite(orgId, childId)
      setInvite({
        token,
        link,
        status: 'pending',
        groupLabel: null,
        createdAt: null,
        claimedAt: null,
      })
      if (!again) Analytics.organizationParentInviteCreated({ source: 'child_profile' })
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : t('failed'), { type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('copyManually'), link)
    }
  }

  const whatsapp = (link: string) => {
    const text = t('shareMessage', { name: childName, url: link })
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const review = async (approve: boolean) => {
    setBusy(true)
    try {
      await apiClient.reviewChildInviteClaim(orgId, childId, approve)
      if (approve) onConnected()
      else await load()
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : t('failed'), { type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <div className="h-40 animate-pulse rounded-3xl border border-gray-100 bg-white" />
  }

  const shell = 'rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6'

  // the parent opened the link and the phone did not match: someone has to say yes or no
  if (invite?.status === 'pending_review') {
    return (
      <section className={`${shell} border-amber-200 bg-amber-50`}>
        <h3 className="text-base font-semibold text-amber-900">{t('reviewTitle')}</h3>
        <p className="mt-1 text-sm text-amber-800">
          {isAdmin ? t('reviewHintAdmin') : t('reviewHintSpecialist')}
        </p>
        {isAdmin && (
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void review(true)}
              className={buttonClass('primary')}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {t('approve')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void review(false)}
              className={buttonClass('secondary')}
            >
              {t('reject')}
            </button>
          </div>
        )}
      </section>
    )
  }

  if (!invite) {
    return (
      <section className={shell}>
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-gray-900">{t('title')}</h3>
            <p className="mt-1 text-sm text-gray-500">{t('hint')}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void make(false)}
              className={`${buttonClass('primary')} mt-4 !min-h-[48px] whitespace-nowrap`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              )}
              {t('get')}
            </button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className={shell}>
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
          <UserPlus className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-gray-900">{t('readyTitle')}</h3>
          <p className="mt-1 text-sm text-gray-500">{t('readyHint')}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => whatsapp(invite.link)}
        className={`${buttonClass('primary')} mt-5 w-full !min-h-[52px] whitespace-nowrap !text-base`}
      >
        <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        {t('sendWhatsapp')}
      </button>

      <div className="mt-3 flex items-center gap-2 rounded-2xl border border-gray-200 bg-gray-50 py-1.5 pl-4 pr-1.5">
        <p className="min-w-0 flex-1 truncate text-sm text-gray-600" title={invite.link}>
          {invite.link}
        </p>
        <button
          type="button"
          onClick={() => void copy(invite.link)}
          className={`${buttonClass('secondary')} shrink-0 whitespace-nowrap !rounded-xl`}
        >
          {copied ? (
            <Check className="h-5 w-5 shrink-0 text-green-600" aria-hidden="true" />
          ) : (
            <Copy className="h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          {copied ? t('copied') : t('copy')}
        </button>
      </div>

      <div className="mt-5 flex flex-col items-center rounded-2xl bg-gray-50 px-4 py-5 text-center">
        <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-gray-100">
          <ChildInviteQr link={invite.link} />
        </div>
        <p className="mt-3 text-sm text-gray-500">{t('qrHint')}</p>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 border-t border-gray-100 pt-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void make(true)}
          className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap text-sm font-semibold text-primary-600 hover:underline disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
          )}
          {t('newLink')}
        </button>
        <p className="text-xs text-gray-400">{t('newLinkHint')}</p>
      </div>
    </section>
  )
}
