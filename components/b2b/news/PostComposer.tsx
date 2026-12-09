'use client'

import { useRef } from 'react'
import { ArrowLeft, Eye, Loader2, Send, X } from 'lucide-react'
import { PostCard } from './PostCard'
import { ComposerPhotos } from './ComposerPhotos'
import { PostPhotos } from './PostPhotos'
import { Modal } from '@/components/ui/Modal'
import { AudienceSection } from './composer/AudienceSection'
import { PostTypeSection } from './composer/PostTypeSection'
import { PostContentSection } from './composer/PostContentSection'
import { usePostComposer } from './composer/usePostComposer'
import { Props } from './composer/composerHelpers'

/**
 * Writing a post — something a teacher does several times a day, mostly on a phone. On a phone it
 * fills the screen and stays still; the actions sit at the bottom as before: look at the post
 * first, then publish it.
 */
export function PostComposer(props: Props) {
  const composer = usePostComposer(props)
  const {
    mode,
    post,
    onClose,
    t,
    uid,
    draft,
    previewing,
    setPreviewing,
    submitting,
    submitError,
    uploads,
    photoBlocked,
    localPhotos,
    savedPhotos,
    goPreview,
    submit,
    previewType,
    previewAudience,
    dateLabel,
  } = composer
  const body = useRef<HTMLDivElement>(null)

  // when something is missing, bring the first thing to fix into view
  const showFirstProblem = () =>
    requestAnimationFrame(() =>
      body.current
        ?.querySelector('[role="alert"]')
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    )

  return (
    <Modal
      onClose={() => !submitting && onClose()}
      size="xl"
      fullscreen
      layer="z-[100]"
      labelledBy={`${uid}-title`}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 py-3 pl-4 pr-2 sm:py-4 sm:pl-6 sm:pr-4">
        <h2
          id={`${uid}-title`}
          className="min-w-0 truncate text-base font-semibold text-gray-900 sm:text-lg"
        >
          {previewing
            ? t('preview')
            : mode === 'edit'
              ? t('composerEditTitle')
              : t('composerTitle')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label={t('close')}
          title={t('close')}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div
        ref={body}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5"
      >
        {previewing ? (
          <>
            <p className="text-sm text-gray-500">{t('previewHint')}</p>
            <PostCard
              type={previewType}
              typeLabel={t(
                previewType === 'child_update'
                  ? 'typeChild'
                  : previewType === 'activity_update'
                    ? 'typeActivity'
                    : 'typeAnnouncement'
              )}
              audienceLabel={previewAudience}
              title={draft.title.trim() || null}
              body={draft.body.trim()}
              photos={<PostPhotos photos={mode === 'create' ? localPhotos : savedPhotos} />}
              authorName={post?.authorName ?? ''}
              dateLabel={dateLabel}
            />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-start gap-3">
              <AudienceSection composer={composer} />
              <PostTypeSection composer={composer} />
            </div>

            {mode === 'create' ? (
              <ComposerPhotos
                photos={uploads.photos}
                onAdd={uploads.add}
                onRemove={uploads.remove}
              />
            ) : (
              savedPhotos.length > 0 && (
                <div>
                  <PostPhotos photos={savedPhotos} />
                  <p className="mt-2 text-xs text-gray-500">{t('editPhotosLocked')}</p>
                </div>
              )
            )}

            {/* the text after the photos: teachers write about what they have just picked */}
            <PostContentSection composer={composer} />
          </>
        )}

        <p className="text-xs text-gray-400">{t('privacyNote')}</p>

        {submitError && (
          <p role="alert" className="text-sm text-red-600">
            {submitError}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
        {previewing ? (
          <button
            type="button"
            onClick={() => setPreviewing(false)}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t('backToEdit')}
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 disabled:opacity-50"
          >
            {t('cancel')}
          </button>
        )}

        <div className="flex items-center gap-2">
          {!previewing && (
            <button
              type="button"
              onClick={() => {
                goPreview()
                showFirstProblem()
              }}
              disabled={submitting || photoBlocked}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${
                mode === 'create'
                  ? 'bg-primary-600 text-white hover:bg-primary-700'
                  : 'border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              <Eye className="h-4 w-4" aria-hidden="true" /> {t('preview')}
            </button>
          )}
          {(previewing || mode === 'edit') && (
            <button
              type="button"
              onClick={async () => {
                await submit()
                showFirstProblem()
              }}
              disabled={submitting || photoBlocked}
              className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              {mode === 'edit'
                ? submitting
                  ? t('saving')
                  : t('save')
                : submitting
                  ? t('publishing')
                  : t('publish')}
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
