'use client'

import { Lock } from 'lucide-react'
import { Select } from '@/components/ui/Select'
import { allowedAudiences, type OrgPostAudienceType } from '@/lib/b2b/orgPosts'
import type { ComposerCtx } from './usePostComposer'
import { AUDIENCE_ICON } from './composerHelpers'

const TILE_LABEL: Record<OrgPostAudienceType, string> = {
  organization: 'audTileAll',
  group: 'audTileGroup',
  child: 'audTileChild',
}

/**
 * «Кому»: first whom (all families / a group / one child) as three tiles, then the groups or the
 * children in our list picker right below.
 */
export function AudienceSection({ composer }: { composer: ComposerCtx }) {
  const {
    audienceError,
    audienceLabel,
    childList,
    draft,
    errorText,
    groups,
    mode,
    selectedGroup,
    set,
    setDraft,
    t,
    uid,
  } = composer

  if (mode === 'edit') {
    return (
      <p
        title={t('audienceLocked')}
        className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700"
      >
        <Lock className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />
        <span className="truncate">{audienceLabel}</span>
      </p>
    )
  }

  const audiences = allowedAudiences()

  return (
    <fieldset className="w-full min-w-0">
      <legend className="mb-2 text-sm font-semibold text-gray-900">{t('whoTitle')}</legend>

      <div className={`grid gap-2 ${audiences.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {audiences.map((aud) => {
          const Icon = AUDIENCE_ICON[aud]
          const checked = draft.audienceType === aud
          return (
            <label
              key={aud}
              className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-center text-sm font-medium leading-tight transition-colors focus-within:ring-2 focus-within:ring-primary-300 ${
                checked
                  ? 'border-primary-500 bg-primary-50 text-primary-800'
                  : audienceError
                    ? 'border-red-200 text-gray-700'
                    : 'border-gray-200 text-gray-700 hover:border-gray-300'
              }`}
            >
              <input
                type="radio"
                name={`${uid}-audience`}
                className="sr-only"
                checked={checked}
                onChange={() =>
                  setDraft((d) => ({
                    ...d,
                    audienceType: aud,
                    // a single group needs no second tap
                    groupId: aud === 'group' && groups.length === 1 ? groups[0].id : '',
                    childId: '',
                  }))
                }
              />
              <Icon
                className={`h-5 w-5 ${checked ? 'text-primary-600' : 'text-gray-400'}`}
                aria-hidden="true"
              />
              {t(TILE_LABEL[aud])}
            </label>
          )
        })}
      </div>

      {draft.audienceType === 'organization' && (
        <p className="mt-2 text-xs text-gray-500">{t('audOrganizationHint')}</p>
      )}

      {draft.audienceType === 'group' && (
        <div className="mt-3">
          <Select
            value={draft.groupId}
            onChange={(id) => set('groupId', id)}
            placeholder={groups.length ? t('selectGroup') : t('noGroups')}
            disabled={groups.length === 0}
            options={groups.map((g) => {
              const owner = (g as { ownerName?: string }).ownerName
              return { value: g.id, label: owner ? `${g.name} — ${owner}` : g.name }
            })}
          />
          {selectedGroup?.parentCount !== undefined && (
            <p className="mt-2 text-xs text-gray-500">
              {t('reach', { count: selectedGroup.parentCount })}
            </p>
          )}
        </div>
      )}

      {draft.audienceType === 'child' && (
        <div className="mt-3">
          <Select
            value={draft.childId}
            onChange={(id) => set('childId', id)}
            placeholder={childList.length ? t('selectChild') : t('noChildren')}
            disabled={childList.length === 0}
            options={childList.map((c) => ({ value: c.id, label: c.name }))}
          />
          <p className="mt-2 text-xs text-gray-500">{t('audChildHint')}</p>
        </div>
      )}

      {audienceError && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {errorText(audienceError)}
        </p>
      )}
    </fieldset>
  )
}
