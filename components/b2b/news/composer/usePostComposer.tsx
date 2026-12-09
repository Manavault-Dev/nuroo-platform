'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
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
import { apiClient } from '@/lib/b2b/api'
import { type PhotoItem } from '../PostPhotos'
import { usePhotoUploads } from '../usePhotoUploads'
import { Props } from './composerHelpers'

/**
 * The last audience a post went to, per organization, kept on this device: a teacher writes to
 * the same group several times a day. Only "all families" and groups are kept — a private
 * message to one child is never offered again by itself.
 */
type RememberedAudience = { type: 'organization' } | { type: 'group'; groupId: string }
const audienceKey = (orgId: string) => `nuroo.news.lastAudience.${orgId}`

function readAudience(orgId: string): RememberedAudience | null {
  try {
    const raw = window.localStorage.getItem(audienceKey(orgId))
    return raw ? (JSON.parse(raw) as RememberedAudience) : null
  } catch {
    return null
  }
}

function rememberAudience(orgId: string, draft: PostDraft) {
  const value: RememberedAudience | null =
    draft.audienceType === 'organization'
      ? { type: 'organization' }
      : draft.audienceType === 'group' && draft.groupId
        ? { type: 'group', groupId: draft.groupId }
        : null
  if (!value) return
  try {
    window.localStorage.setItem(audienceKey(orgId), JSON.stringify(value))
  } catch {
    // private mode or full storage: the choice is simply not remembered
  }
}

export function usePostComposer({
  mode,
  isAdmin,
  groups,
  childList,
  orgId,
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

  // A new post starts addressed like the last one; with a single possible audience (a teacher
  // with one group) it is chosen right away. Runs again when groups arrive, until chosen.
  useEffect(() => {
    if (mode !== 'create' || draft.audienceType !== null) return
    const last = readAudience(orgId)
    let pick: Pick<PostDraft, 'audienceType' | 'groupId'> | null = null
    if (last?.type === 'organization' && isAdmin)
      pick = { audienceType: 'organization', groupId: '' }
    else if (last?.type === 'group' && groups.some((g) => g.id === last.groupId))
      pick = { audienceType: 'group', groupId: last.groupId }
    else if (!isAdmin && groups.length === 1)
      pick = { audienceType: 'group', groupId: groups[0].id }
    if (pick) setDraft((d) => (d.audienceType === null ? { ...d, ...pick, childId: '' } : d))
  }, [mode, draft.audienceType, orgId, isAdmin, groups])

  const uploads = usePhotoUploads(mode === 'create' ? orgId : undefined)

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

  // Photos still uploading, or one that failed, hold the post back.
  const photoBlocked =
    mode === 'create' && uploads.photos.length > 0 && (uploads.uploading || uploads.hasErrors)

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

  // On a computer the cursor waits in the text. Not on a phone: there one starts with the photos,
  // and a keyboard opened by itself would cover them.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) bodyRef.current?.focus()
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
        rememberAudience(orgId, draft)
      }
    } catch (e) {
      setSubmitError(e instanceof Error && e.message ? e.message : t('errorGeneric'))
      setSubmitting(false)
    }
  }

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
    uploads,
    ctx,
    errors,
    set,
    photoBlocked,
    localPhotos,
    savedPhotos,
    errorText,
    has,
    audienceError,
    goPreview,
    submit,
    selectedGroup,
    previewType,
    previewAudience,
    dateLabel,
    inputCls,
  }
}

export type ComposerCtx = ReturnType<typeof usePostComposer>
