'use client'

import type { ComposerCtx } from './usePostComposer'

export function PostTypeSection({ composer }: { composer: ComposerCtx }) {
  const { draft, mode, set, t, uid } = composer

  return (
    <>
      {/* ── Type (not for one-child messages) ─────────────────── */}
      {mode === 'create' && draft.audienceType !== 'child' && (
        <fieldset>
          <legend className="text-sm font-semibold text-gray-900 mb-2">{t('typeLabel')}</legend>
          <div className="inline-flex rounded-xl border border-gray-200 p-1 bg-gray-50">
            {(['announcement', 'activity_update'] as const).map((value) => (
              <label
                key={value}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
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
          </div>
        </fieldset>
      )}
    </>
  )
}
