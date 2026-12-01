'use client'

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

export function PostComposer(props: Props) {
  const composer = usePostComposer(props)
  const {
    mode,
    isAdmin,
    onOpenConsents,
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
    consent,
    photoBlocked,
    localPhotos,
    savedPhotos,
    goPreview,
    submit,
    previewType,
    previewAudience,
    dateLabel,
  } = composer

  // Rendered on <body>, above the app chrome (header, sidebar).
  return (
    <Modal
      onClose={() => !submitting && onClose()}
      size="xl"
      layer="z-[100]"
      labelledBy={`${uid}-title`}
    >
      <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-gray-100">
        <h2 id={`${uid}-title`} className="text-lg font-semibold text-gray-900">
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
          className="p-2 -mr-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-6 py-5 overflow-y-auto space-y-6">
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
            <p className="text-xs text-gray-500">{t('privacyNote')}</p>
          </>
        ) : (
          <>
            <AudienceSection composer={composer} />

            <PostTypeSection composer={composer} />

            <PostContentSection composer={composer} />

            {mode === 'create' ? (
              <ComposerPhotos
                photos={uploads.photos}
                onAdd={uploads.add}
                onRemove={uploads.remove}
                consent={consent}
                isAdmin={isAdmin}
                onOpenConsents={onOpenConsents}
              />
            ) : (
              savedPhotos.length > 0 && (
                <div>
                  <PostPhotos photos={savedPhotos} />
                  <p className="mt-2 text-xs text-gray-500">{t('editPhotosLocked')}</p>
                </div>
              )
            )}

            <p className="text-xs text-gray-500">{t('privacyNote')}</p>
          </>
        )}

        {submitError && (
          <p role="alert" className="text-sm text-red-600">
            {submitError}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-gray-100">
        {previewing ? (
          <button
            type="button"
            onClick={() => setPreviewing(false)}
            disabled={submitting}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" /> {t('backToEdit')}
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 disabled:opacity-50"
          >
            {t('cancel')}
          </button>
        )}

        <div className="flex items-center gap-2">
          {!previewing && (
            <button
              type="button"
              onClick={goPreview}
              disabled={submitting || photoBlocked}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <Eye className="w-4 h-4" /> {t('preview')}
            </button>
          )}
          {(previewing || mode === 'edit') && (
            <button
              type="button"
              onClick={() => void submit()}
              disabled={submitting || photoBlocked}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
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
