'use client'

import { allowedAudiences } from '@/lib/b2b/orgPosts'
import type { ComposerCtx } from './usePostComposer'
import { AUDIENCE_ICON } from './composerHelpers'

export function AudienceSection({ composer }: { composer: ComposerCtx }) {
  const {
    audienceError,
    audienceLabel,
    childFilter,
    childList,
    draft,
    errorText,
    groups,
    inputCls,
    isAdmin,
    mode,
    selectedGroup,
    set,
    setChildFilter,
    t,
    uid,
    visibleChildren,
  } = composer

  return (
    <>
      {/* ── Audience ─────────────────────────────────────────── */}
      {mode === 'create' ? (
        <fieldset>
          <legend className="text-sm font-semibold text-gray-900 mb-3">{t('whoTitle')}</legend>
          <div className="space-y-2">
            {allowedAudiences(isAdmin).map((aud) => {
              const Icon = AUDIENCE_ICON[aud]
              const checked = draft.audienceType === aud
              const label = t(
                aud === 'organization'
                  ? 'audOrganization'
                  : aud === 'group'
                    ? 'audGroup'
                    : 'audChild'
              )
              const hint = t(
                aud === 'organization'
                  ? 'audOrganizationHint'
                  : aud === 'group'
                    ? 'audGroupHint'
                    : 'audChildHint'
              )
              return (
                <label
                  key={aud}
                  className={`flex items-start gap-3 p-3.5 border rounded-xl cursor-pointer transition-colors ${
                    checked
                      ? 'border-primary-500 bg-primary-50/50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name={`${uid}-audience`}
                    checked={checked}
                    onChange={() => set('audienceType', aud)}
                    className="mt-1 text-primary-600 focus:ring-primary-500"
                  />
                  <Icon className="w-4 h-4 mt-1 text-gray-500 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-gray-900">{label}</span>
                    <span className="block text-xs text-gray-500">{hint}</span>
                  </span>
                </label>
              )
            })}
          </div>

          {draft.audienceType === 'group' && (
            <div className="mt-3">
              <label htmlFor={`${uid}-group`} className="sr-only">
                {t('selectGroup')}
              </label>
              <select
                id={`${uid}-group`}
                value={draft.groupId}
                onChange={(e) => set('groupId', e.target.value)}
                className={inputCls}
              >
                <option value="">{groups.length ? t('selectGroup') : t('noGroups')}</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                    {isAdmin && (g as { ownerName?: string }).ownerName
                      ? ` — ${(g as { ownerName?: string }).ownerName}`
                      : ''}
                  </option>
                ))}
              </select>
              {selectedGroup?.parentCount !== undefined && (
                <p className="mt-1.5 text-xs text-gray-500">
                  {t('reach', { count: selectedGroup.parentCount })}
                </p>
              )}
            </div>
          )}

          {draft.audienceType === 'child' && (
            <div className="mt-3 space-y-2">
              {childList.length > 8 && (
                <>
                  <label htmlFor={`${uid}-child-filter`} className="sr-only">
                    {t('selectChild')}
                  </label>
                  <input
                    id={`${uid}-child-filter`}
                    type="search"
                    value={childFilter}
                    onChange={(e) => setChildFilter(e.target.value)}
                    placeholder={t('selectChild')}
                    className={inputCls}
                  />
                </>
              )}
              <label htmlFor={`${uid}-child`} className="sr-only">
                {t('selectChild')}
              </label>
              <select
                id={`${uid}-child`}
                value={draft.childId}
                onChange={(e) => set('childId', e.target.value)}
                className={inputCls}
              >
                <option value="">{childList.length ? t('selectChild') : t('noChildren')}</option>
                {visibleChildren.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {audienceError && (
            <p role="alert" className="mt-2 text-xs text-red-600">
              {errorText(audienceError)}
            </p>
          )}
        </fieldset>
      ) : (
        <div className="rounded-xl bg-gray-50 px-4 py-3">
          <p className="text-sm font-medium text-gray-900">{audienceLabel}</p>
          <p className="text-xs text-gray-500 mt-0.5">{t('audienceLocked')}</p>
        </div>
      )}
    </>
  )
}
