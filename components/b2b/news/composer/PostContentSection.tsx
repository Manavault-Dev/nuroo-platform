'use client'

import { TITLE_MAX } from '@/lib/b2b/orgPosts'
import type { ComposerCtx } from './usePostComposer'
import { WritingBox } from './WritingBox'

export function PostContentSection({ composer }: { composer: ComposerCtx }) {
  const { draft, errorText, has, inputCls, set, t, uid } = composer

  return (
    <>
      {/* ── Content ───────────────────────────────────────────── */}
      <div className="space-y-4">
        <div>
          <label
            htmlFor={`${uid}-post-title`}
            className="block text-sm font-semibold text-gray-900 mb-1.5"
          >
            {t('titleLabel')}
          </label>
          <input
            id={`${uid}-post-title`}
            type="text"
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder={t('titlePlaceholder')}
            maxLength={TITLE_MAX + 50}
            aria-invalid={has('titleTooLong')}
            className={inputCls}
          />
          {has('titleTooLong') && (
            <p role="alert" className="mt-1 text-xs text-red-600">
              {errorText('titleTooLong')}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${uid}-post-body`}
            className="block text-sm font-semibold text-gray-900 mb-1.5"
          >
            {t('bodyLabel')}
          </label>
          <WritingBox composer={composer} />
          {(has('bodyRequired') || has('bodyTooLong')) && (
            <p role="alert" className="mt-1 text-xs text-red-600">
              {has('bodyRequired') && errorText('bodyRequired')}
              {has('bodyTooLong') && errorText('bodyTooLong')}
            </p>
          )}
        </div>
      </div>
    </>
  )
}
