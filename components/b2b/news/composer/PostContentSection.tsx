'use client'

import { BODY_MAX, TITLE_MAX } from '@/lib/b2b/orgPosts'
import type { ComposerCtx } from './usePostComposer'

export function PostContentSection({ composer }: { composer: ComposerCtx }) {
  const { bodyRef, draft, errorText, has, inputCls, set, t, uid } = composer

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
          <textarea
            id={`${uid}-post-body`}
            ref={bodyRef}
            value={draft.body}
            onChange={(e) => set('body', e.target.value)}
            rows={6}
            placeholder={t('bodyPlaceholder')}
            aria-invalid={has('bodyRequired') || has('bodyTooLong')}
            className={`${inputCls} resize-y`}
          />
          <div className="mt-1 flex items-start justify-between gap-3">
            <p role="alert" className="text-xs text-red-600">
              {has('bodyRequired') && errorText('bodyRequired')}
              {has('bodyTooLong') && errorText('bodyTooLong')}
            </p>
            <span
              className={`text-xs tabular-nums shrink-0 ${
                draft.body.length > BODY_MAX ? 'text-red-600' : 'text-gray-400'
              }`}
            >
              {draft.body.length}/{BODY_MAX}
            </span>
          </div>
        </div>
      </div>
    </>
  )
}
