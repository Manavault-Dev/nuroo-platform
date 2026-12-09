'use client'

import type { ComposerCtx } from './usePostComposer'

/** Announcement or activity: two small pills next to «Кому» (not for a one-child message). */
export function PostTypeSection({ composer }: { composer: ComposerCtx }) {
  const { draft, mode, set, t, uid } = composer

  if (mode !== 'create' || draft.audienceType === 'child') return null

  return (
    <fieldset className="inline-flex shrink-0 rounded-full bg-gray-100 p-0.5">
      <legend className="sr-only">{t('typeLabel')}</legend>
      {(['announcement', 'activity_update'] as const).map((value) => (
        <label
          key={value}
          className={`cursor-pointer rounded-full px-3 py-1 text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-primary-300 ${
            draft.type === value
              ? 'bg-white text-gray-900 shadow-sm'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <input
            type="radio"
            name={`${uid}-type`}
            className="sr-only"
            checked={draft.type === value}
            onChange={() => set('type', value)}
          />
          {t(value === 'announcement' ? 'typeAnnouncement' : 'typeActivity')}
        </label>
      ))}
    </fieldset>
  )
}
