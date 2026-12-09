'use client'

import { TITLE_MAX } from '@/lib/b2b/orgPosts'
import type { ComposerCtx } from './usePostComposer'
import { WritingBox } from './WritingBox'

/** The title (optional, one quiet line) and the text — the heart of the screen. */
export function PostContentSection({ composer }: { composer: ComposerCtx }) {
  const { draft, errorText, has, set, t, uid } = composer

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${uid}-post-title`} className="sr-only">
          {t('titleLabel')}
        </label>
        <input
          id={`${uid}-post-title`}
          type="text"
          value={draft.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder={t('titleLabel')}
          maxLength={TITLE_MAX + 50}
          aria-invalid={has('titleTooLong')}
          enterKeyHint="next"
          className="w-full border-0 border-b border-gray-100 bg-transparent px-1 py-2 text-base font-semibold text-gray-900 outline-none placeholder:font-medium placeholder:text-gray-400 focus:border-primary-300"
        />
        {has('titleTooLong') && (
          <p role="alert" className="mt-1 text-xs text-red-600">
            {errorText('titleTooLong')}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${uid}-post-body`} className="sr-only">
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
  )
}
