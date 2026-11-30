'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { ArrowLeft, Eye, Loader2, Send, Users, User, Building2, X } from 'lucide-react'
import {
  BODY_MAX,
  EMPTY_DRAFT,
  TITLE_MAX,
  allowedAudiences,
  buildCreateInput,
  resolvePostType,
  validateDraft,
  type AudienceChild,
  type AudienceGroup,
  type CreateOrgPostInput,
  type DraftErrorCode,
  type OrgPost,
  type OrgPostAudienceType,
  type PostDraft,
} from '@/lib/b2b/orgPosts'
import { apiClient, ApiError } from '@/lib/b2b/api'
import { PostCard } from './PostCard'
import { ComposerPhotos, type ConsentState } from './ComposerPhotos'
import { PostPhotos, type PhotoItem } from './PostPhotos'
import { usePhotoUploads } from './usePhotoUploads'

interface Props {
  mode: 'create' | 'edit'
  isAdmin: boolean
  groups: AudienceGroup[]
  childList: AudienceChild[]
  orgId: string
  /** admins: open the photo consent list */
  onOpenConsents?: () => void
  /** bumped when consents changed, so the photo check runs again */
  consentVersion?: number
  /** edit mode: the post being changed */
  post?: OrgPost
  /** label of the audience, shown read-only while editing */
  audienceLabel?: string
  onClose: () => void
  onCreate: (input: CreateOrgPostInput) => Promise<void>
  onUpdate: (patch: { title: string | null; body: string }) => Promise<void>
}

const AUDIENCE_ICON: Record<OrgPostAudienceType, typeof Users> = {
  organization: Building2,
  group: Users,
  child: User,
}

export function PostComposer({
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

  // Rendered on <body>, above the app chrome (header, sidebar).
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        className="relative w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col"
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
              {/* ── Audience ─────────────────────────────────────────── */}
              {mode === 'create' ? (
                <fieldset>
                  <legend className="text-sm font-semibold text-gray-900 mb-3">
                    {t('whoTitle')}
                  </legend>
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
                          <Icon
                            className="w-4 h-4 mt-1 text-gray-500 shrink-0"
                            aria-hidden="true"
                          />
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
                        <option value="">
                          {childList.length ? t('selectChild') : t('noChildren')}
                        </option>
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

              {/* ── Type (not for one-child messages) ─────────────────── */}
              {mode === 'create' && draft.audienceType !== 'child' && (
                <fieldset>
                  <legend className="text-sm font-semibold text-gray-900 mb-2">
                    {t('typeLabel')}
                  </legend>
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
      </div>
    </div>,
    document.body
  )
}
