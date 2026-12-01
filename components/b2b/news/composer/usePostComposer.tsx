'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  BODY_MAX,
  EMPTY_DRAFT,
  TITLE_MAX,
  buildCreateInput,
  resolvePostType,
  validateDraft,
  type DraftErrorCode,
  type PostDraft,
} from '@/lib/b2b/orgPosts'
import { apiClient, ApiError } from '@/lib/b2b/api'
import { type ConsentState } from '../ComposerPhotos'
import { type PhotoItem } from '../PostPhotos'
import { usePhotoUploads } from '../usePhotoUploads'
import { Props } from './composerHelpers'

export function usePostComposer({
  mode,
  isAdmin,
  groups,
  childList,
  orgId,
  onOpenConsents,
  consentVersion = 0,
  post,
  audienceLabel,
  onClose,
  onCreate,
  onUpdate,
}: Props) {
  const t = useTranslations('b2b.pages.news')
  const locale = useLocale()
  const uid = useId()
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const [draft, setDraft] = useState<PostDraft>(() =>
    mode === 'edit' && post
      ? {
          ...EMPTY_DRAFT,
          audienceType: post.audienceType,
          type: post.type === 'child_update' ? 'announcement' : post.type,
          title: post.title ?? '',
          body: post.body,
        }
      : EMPTY_DRAFT
  )
  const [previewing, setPreviewing] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [childFilter, setChildFilter] = useState('')

  const uploads = usePhotoUploads(mode === 'create' ? orgId : undefined)
  const [consent, setConsent] = useState<ConsentState>('idle')

  const ctx = useMemo(
    () => ({
      isAdmin,
      groups,
      children: childList,
      photoCount: mode === 'create' ? uploads.readyCount : (post?.media.length ?? 0),
    }),
    [isAdmin, groups, childList, mode, uploads.readyCount, post?.media.length]
  )
  const errors = useMemo<DraftErrorCode[]>(() => {
    const found = validateDraft(draft, ctx)
    // While editing, the audience is fixed and was valid when published.
    return mode === 'edit'
      ? found.filter((c) => c === 'bodyRequired' || c === 'bodyTooLong' || c === 'titleTooLong')
      : found
  }, [draft, ctx, mode])

  const set = <K extends keyof PostDraft>(key: K, value: PostDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))

  // ── Photos need consent from every child in the audience ─────────────────
  const audienceErrors = errors.some((c) =>
    [
      'audienceRequired',
      'audienceNotAllowed',
      'groupRequired',
      'groupOwnerUnknown',
      'childRequired',
    ].includes(c)
  )
  const audiencePayload = useMemo(
    () => (mode === 'create' && !audienceErrors ? buildCreateInput(draft, ctx).audience : null),
    [mode, audienceErrors, draft, ctx]
  )
  const audienceKey = audiencePayload ? JSON.stringify(audiencePayload) : ''

  const checkConsent = useCallback(
    async (audience: NonNullable<typeof audiencePayload>) => {
      setConsent('checking')
      try {
        setConsent(await apiClient.getPhotoEligibility(orgId, audience))
      } catch {
        setConsent('failed')
      }
    },
    [orgId]
  )

  useEffect(() => {
    if (mode !== 'create' || uploads.readyCount === 0 || !audiencePayload) {
      setConsent('idle')
      return
    }
    void checkConsent(audiencePayload)
    // audienceKey stands for the audience; consentVersion re-checks after edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, uploads.readyCount > 0, audienceKey, consentVersion, checkConsent])

  const photoBlocked =
    mode === 'create' &&
    uploads.photos.length > 0 &&
    (uploads.uploading ||
      uploads.hasErrors ||
      (uploads.readyCount > 0 &&
        (consent === 'idle' ||
          consent === 'checking' ||
          consent === 'failed' ||
          !consent.eligible)))

  const localPhotos: PhotoItem[] = uploads.photos
    .filter((p) => p.status === 'ready')
    .map((p) => ({
      key: p.localId,
      loadThumb: () => Promise.resolve(p.previewUrl),
      loadFull: () => Promise.resolve(p.previewUrl),
    }))
  const savedPhotos: PhotoItem[] = (post?.media ?? []).map((m) => ({
    key: m.id,
    loadThumb: () => apiClient.postPhotoUrl(orgId, m.id, 'thumb'),
    loadFull: () => apiClient.postPhotoUrl(orgId, m.id, 'full'),
  }))

  // Close on Escape (unless a request is in flight).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, submitting])

  useEffect(() => {
    bodyRef.current?.focus()
  }, [])

  const errorText = (code: DraftErrorCode) =>
    t(`errors.${code}`, { max: code === 'titleTooLong' ? TITLE_MAX : BODY_MAX })
  const has = (code: DraftErrorCode) => showErrors && errors.includes(code)
  const audienceError = showErrors
    ? errors.find((c) =>
        [
          'audienceRequired',
          'audienceNotAllowed',
          'groupRequired',
          'groupOwnerUnknown',
          'childRequired',
        ].includes(c)
      )
    : undefined

  const goPreview = () => {
    setShowErrors(true)
    if (errors.length === 0 && !photoBlocked) setPreviewing(true)
  }

  const submit = async () => {
    setShowErrors(true)
    if (errors.length > 0 || photoBlocked) {
      setPreviewing(false)
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      if (mode === 'edit') {
        await onUpdate({ title: draft.title.trim() || null, body: draft.body.trim() })
      } else {
        await onCreate(buildCreateInput(draft, ctx, uploads.mediaIds))
      }
    } catch (e) {
      // Someone withdrew a consent while the post was being written.
      if (e instanceof ApiError && e.code === 'PHOTO_CONSENT_MISSING' && audiencePayload) {
        setPreviewing(false)
        void checkConsent(audiencePayload)
      }
      setSubmitError(e instanceof Error && e.message ? e.message : t('errorGeneric'))
      setSubmitting(false)
    }
  }

  const visibleChildren = useMemo(() => {
    const q = childFilter.trim().toLowerCase()
    return q ? childList.filter((c) => c.name.toLowerCase().includes(q)) : childList
  }, [childList, childFilter])

  const selectedGroup = groups.find((g) => g.id === draft.groupId)
  const previewType = resolvePostType(draft)
  const previewAudience =
    mode === 'edit'
      ? (audienceLabel ?? '')
      : draft.audienceType === 'organization'
        ? t('audienceOrganization')
        : draft.audienceType === 'group'
          ? t('audienceGroupNamed', { name: selectedGroup?.name ?? '' })
          : t('audienceChildNamed', {
              name: childList.find((c) => c.id === draft.childId)?.name ?? '',
            })

  const dateLabel = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())

  const inputCls =
    'w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none bg-white'

  return {
    mode,
    isAdmin,
    groups,
    childList,
    orgId,
    onOpenConsents,
    consentVersion,
    post,
    audienceLabel,
    onClose,
    onCreate,
    onUpdate,
    t,
    locale,
    uid,
    bodyRef,
    draft,
    setDraft,
    previewing,
    setPreviewing,
    showErrors,
    setShowErrors,
    submitting,
    setSubmitting,
    submitError,
    setSubmitError,
    childFilter,
    setChildFilter,
    uploads,
    consent,
    setConsent,
    ctx,
    errors,
    set,
    audienceErrors,
    audiencePayload,
    audienceKey,
    checkConsent,
    photoBlocked,
    localPhotos,
    savedPhotos,
    errorText,
    has,
    audienceError,
    goPreview,
    submit,
    visibleChildren,
    selectedGroup,
    previewType,
    previewAudience,
    dateLabel,
    inputCls,
  }
}

export type ComposerCtx = ReturnType<typeof usePostComposer>
