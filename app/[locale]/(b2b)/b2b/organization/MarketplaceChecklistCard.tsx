'use client'

import { Check, Eye, EyeOff, Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  orgFieldDomId,
  orgMarketplaceChecklist,
  type OrgChecklistId,
} from '@/lib/b2b/orgMarketplaceChecklist'
import type { OrganizationCtx } from './useOrganizationPage'

/** Scrolls to the field that fixes an item and puts the cursor there. */
function goToField(id: OrgChecklistId) {
  const el = document.getElementById(orgFieldDomId(id))
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  window.setTimeout(() => el.focus({ preventScroll: true }), 350)
}

/**
 * The first thing an admin sees on the organization page: is the centre findable by parents,
 * and if not, exactly what is missing. One tap on a missing item jumps to its field; one tap on
 * the big button switches the listing on. The list updates while typing, before saving.
 */
export function MarketplaceChecklistCard({ ctx }: { ctx: OrganizationCtx }) {
  const t = useTranslations('b2b.pages.organization.checklist')
  const {
    categories,
    city,
    address,
    contactPhone,
    whatsappNumber,
    logoUrl,
    description,
    isPublicMarketplaceEnabled: isPublic,
    setIsPublicMarketplaceEnabled,
    currentOrg,
    saving,
  } = ctx

  const list = orgMarketplaceChecklist({
    description,
    city,
    address,
    contactPhone,
    whatsappNumber,
    logoUrl,
    categories,
  })
  const saved =
    (currentOrg as { isPublicMarketplaceEnabled?: boolean } | null)?.isPublicMarketplaceEnabled ===
    true
  const switchedUnsaved = isPublic !== saved
  const complete = list.next === null

  const state = !isPublic ? 'hidden' : complete ? 'live' : 'liveThin'
  const tone =
    state === 'hidden'
      ? 'border-amber-200 bg-amber-50'
      : state === 'live'
        ? 'border-teal-200 bg-teal-50'
        : 'border-gray-100 bg-white'

  return (
    <section
      aria-labelledby="org-marketplace-checklist"
      className={`rounded-3xl border p-5 shadow-sm sm:p-6 ${tone}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="org-marketplace-checklist" className="text-lg font-bold text-gray-900">
          {t(`${state}.title`)}
        </h3>
        <p className="text-sm font-semibold text-gray-600">
          {t('progress', { done: list.doneCount, total: list.total })}
        </p>
      </div>
      <p className="mt-1 text-base text-gray-700">{t(`${state}.hint`)}</p>

      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-black/5"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={list.percent}
        aria-label={t('progress', { done: list.doneCount, total: list.total })}
      >
        <div
          className="h-full rounded-full bg-primary-600 transition-all"
          style={{ width: `${list.percent}%` }}
        />
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {list.items.map((item) => (
          <li key={item.id}>
            {item.done ? (
              <div className="flex min-h-[44px] items-center gap-3 rounded-2xl bg-white/70 px-4 py-2 text-base text-gray-500">
                <Check className="h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />
                <span>{t(`item.${item.id}`)}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => goToField(item.id)}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl border border-primary-200 bg-white px-4 py-2 text-left text-base font-semibold text-primary-700 transition-colors hover:bg-primary-50"
              >
                <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t(`add.${item.id}`)}</span>
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        {switchedUnsaved ? (
          <>
            <button
              type="submit"
              form="org-form"
              disabled={saving}
              className="inline-flex min-h-[48px] items-center justify-center whitespace-nowrap rounded-2xl bg-primary-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50"
            >
              {isPublic ? t('saveShow') : t('saveHide')}
            </button>
            <button
              type="button"
              onClick={() => setIsPublicMarketplaceEnabled(saved)}
              className="inline-flex min-h-[48px] items-center justify-center whitespace-nowrap rounded-2xl border border-gray-300 bg-white px-6 py-3 text-base font-semibold text-gray-700 transition-colors hover:bg-gray-50"
            >
              {t('undo')}
            </button>
          </>
        ) : isPublic ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => setIsPublicMarketplaceEnabled(false)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-2 py-2 text-sm font-medium text-gray-500 transition-colors hover:text-gray-800"
          >
            <EyeOff className="h-5 w-5 shrink-0" aria-hidden="true" />
            {t('hide')}
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => setIsPublicMarketplaceEnabled(true)}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-primary-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50 sm:w-auto"
          >
            <Eye className="h-5 w-5 shrink-0" aria-hidden="true" />
            {t('show')}
          </button>
        )}
      </div>
    </section>
  )
}
