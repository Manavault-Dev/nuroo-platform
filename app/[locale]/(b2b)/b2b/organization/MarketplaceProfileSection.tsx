'use client'

import {
  Loader2,
  Globe,
  Eye,
  EyeOff,
  Phone,
  MessageCircle,
  MapPin,
  Image as ImageIcon,
  AlignLeft,
  Upload,
  X,
  RotateCcw,
} from 'lucide-react'
import type { OrganizationCtx } from './useOrganizationPage'
import {
  DEFAULT_IMAGE_POSITION,
  DEFAULT_IMAGE_SCALE,
  valueOrDefault,
  imageCropStyle,
  isValidImageSource,
  CropControl,
} from './organizationHelpers'

export function MarketplaceProfileSection({ ctx }: { ctx: OrganizationCtx }) {
  const {
    address,
    contactPhone,
    coverImageUrl,
    coverInputRef,
    coverPositionX,
    coverPositionY,
    coverScale,
    currentOrg,
    description,
    handleImageUpload,
    iconInputCls,
    inputCls,
    isPublicMarketplaceEnabled,
    logoInputRef,
    logoPositionX,
    logoPositionY,
    logoScale,
    logoUrl,
    removeImage,
    resetImageCrop,
    saving,
    setAddress,
    setContactPhone,
    setCoverImageUrl,
    setCoverPositionX,
    setCoverPositionY,
    setCoverScale,
    setDescription,
    setIsPublicMarketplaceEnabled,
    setLogoPositionX,
    setLogoPositionY,
    setLogoScale,
    setLogoUrl,
    setWebsiteUrl,
    setWhatsappNumber,
    t,
    uploadedImages,
    uploadingImage,
    websiteUrl,
    whatsappNumber,
  } = ctx

  return (
    <>
      {/* ── Marketplace Profile ── */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-start justify-between mb-1">
          <div>
            <h3 className="text-base font-semibold text-gray-900">{t('marketplaceTitle')}</h3>
            <p className="text-sm text-gray-500 mt-1">{t('marketplaceSubtitle')}</p>
          </div>
          {/* Visibility toggle */}
          <button
            type="button"
            disabled={saving}
            onClick={() => setIsPublicMarketplaceEnabled((v) => !v)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              isPublicMarketplaceEnabled
                ? 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100'
                : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100'
            }`}
          >
            {isPublicMarketplaceEnabled ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            {isPublicMarketplaceEnabled ? t('visible') : t('hidden')}
          </button>
        </div>

        {!isPublicMarketplaceEnabled && (
          <div className="mt-4 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 text-sm text-amber-700">
            {t('marketplaceHiddenHint')}
          </div>
        )}

        <div className="mt-5 space-y-5">
          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
              <AlignLeft className="w-3.5 h-3.5 text-gray-400" />
              {t('description')}
            </label>
            <textarea
              id="org-field-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1000}
              rows={3}
              disabled={saving}
              placeholder={t('descriptionPlaceholder')}
              className={inputCls + ' resize-none'}
            />
            <p className="text-xs text-gray-400 mt-1 text-right">{description.length}/1000</p>
          </div>

          {/* Address */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-gray-400" />
              {t('address')}
            </label>
            <input
              id="org-field-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={300}
              disabled={saving}
              placeholder={t('addressPlaceholder')}
              className={inputCls}
            />
          </div>

          {/* Phone + WhatsApp */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-gray-400" />
                {t('contactPhone')}
              </label>
              <div className="flex items-center border border-gray-300 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-primary-500 focus-within:border-primary-500">
                <input
                  id="org-field-contact"
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  maxLength={50}
                  disabled={saving}
                  placeholder="+996 700 000 000"
                  className={iconInputCls}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-gray-400" />
                {t('whatsappNumber')}
              </label>
              <div className="flex items-center border border-gray-300 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-primary-500 focus-within:border-primary-500">
                <input
                  type="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  maxLength={50}
                  disabled={saving}
                  placeholder="+996 700 000 000"
                  className={iconInputCls}
                />
              </div>
            </div>
          </div>

          {/* Website */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-gray-400" />
              {t('websiteUrl')}
            </label>
            <input
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              maxLength={500}
              disabled={saving}
              placeholder="https://example.com"
              className={inputCls}
            />
          </div>

          {/* Logo + Cover URLs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-gray-400" />
                {t('logoUrl')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="org-field-logo"
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  maxLength={500}
                  disabled={saving || uploadingImage === 'logo'}
                  placeholder="https://..."
                  className={inputCls}
                />
                <button
                  type="button"
                  disabled={saving || uploadingImage !== null}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploadingImage === 'logo' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  <span>{uploadingImage === 'logo' ? t('uploadingImage') : t('uploadImage')}</span>
                </button>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageUpload('logo', setLogoUrl, logoInputRef)}
                />
              </div>
              {logoUrl && logoUrl !== ((currentOrg as any)?.logoUrl || '') && (
                <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-primary-100 bg-primary-50 px-3 py-2 text-xs text-primary-700">
                  <span>
                    {uploadedImages.has('logo') ? t('imageSavedHint') : t('imageReadyHint')}
                  </span>
                  <button
                    type="button"
                    disabled={saving || uploadingImage !== null}
                    onClick={() => removeImage('logo')}
                    className="inline-flex items-center gap-1 font-medium text-primary-700 transition-colors hover:text-primary-900 disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{t('removeImage')}</span>
                  </button>
                </div>
              )}
              <p className="mt-1 text-xs text-gray-500">{t('imageSourceHint')}</p>
              {logoUrl && isValidImageSource(logoUrl) && (
                <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-500">
                      {t('logoCrop')}
                    </p>
                    <button
                      type="button"
                      disabled={saving || uploadingImage !== null}
                      onClick={() => resetImageCrop('logo')}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 transition-colors hover:text-gray-800 disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t('resetCrop')}
                    </button>
                  </div>
                  <div className="relative mx-auto mb-4 h-24 w-24 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                    <img
                      src={logoUrl}
                      alt={t('logoPreviewAlt')}
                      className="h-full w-full object-cover"
                      style={imageCropStyle(logoPositionX, logoPositionY, logoScale)}
                      onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <CropControl
                      label={t('cropHorizontal')}
                      min={0}
                      max={100}
                      value={valueOrDefault(logoPositionX, DEFAULT_IMAGE_POSITION)}
                      onChange={setLogoPositionX}
                    />
                    <CropControl
                      label={t('cropVertical')}
                      min={0}
                      max={100}
                      value={valueOrDefault(logoPositionY, DEFAULT_IMAGE_POSITION)}
                      onChange={setLogoPositionY}
                    />
                    <CropControl
                      label={t('cropZoom')}
                      min={1}
                      max={2}
                      step={0.05}
                      value={valueOrDefault(logoScale, DEFAULT_IMAGE_SCALE)}
                      onChange={setLogoScale}
                    />
                  </div>
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-gray-400" />
                {t('coverImageUrl')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  maxLength={500}
                  disabled={saving || uploadingImage === 'cover'}
                  placeholder="https://..."
                  className={inputCls}
                />
                <button
                  type="button"
                  disabled={saving || uploadingImage !== null}
                  onClick={() => coverInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploadingImage === 'cover' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  <span>{uploadingImage === 'cover' ? t('uploadingImage') : t('uploadImage')}</span>
                </button>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageUpload('cover', setCoverImageUrl, coverInputRef)}
                />
              </div>
              {coverImageUrl && coverImageUrl !== ((currentOrg as any)?.coverImageUrl || '') && (
                <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-primary-100 bg-primary-50 px-3 py-2 text-xs text-primary-700">
                  <span>
                    {uploadedImages.has('cover') ? t('imageSavedHint') : t('imageReadyHint')}
                  </span>
                  <button
                    type="button"
                    disabled={saving || uploadingImage !== null}
                    onClick={() => removeImage('cover')}
                    className="inline-flex items-center gap-1 font-medium text-primary-700 transition-colors hover:text-primary-900 disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{t('removeImage')}</span>
                  </button>
                </div>
              )}
              <p className="mt-1 text-xs text-gray-500">{t('imageSourceHint')}</p>
              {coverImageUrl && isValidImageSource(coverImageUrl) && (
                <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-500">
                      {t('coverCrop')}
                    </p>
                    <button
                      type="button"
                      disabled={saving || uploadingImage !== null}
                      onClick={() => resetImageCrop('cover')}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 transition-colors hover:text-gray-800 disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t('resetCrop')}
                    </button>
                  </div>
                  <div className="relative mb-4 h-36 overflow-hidden rounded-2xl border border-gray-200 bg-slate-900 shadow-sm">
                    <img
                      src={coverImageUrl}
                      alt={t('coverPreviewAlt')}
                      className="h-full w-full object-cover"
                      style={imageCropStyle(coverPositionX, coverPositionY, coverScale)}
                      onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <CropControl
                      label={t('cropHorizontal')}
                      min={0}
                      max={100}
                      value={valueOrDefault(coverPositionX, DEFAULT_IMAGE_POSITION)}
                      onChange={setCoverPositionX}
                    />
                    <CropControl
                      label={t('cropVertical')}
                      min={0}
                      max={100}
                      value={valueOrDefault(coverPositionY, DEFAULT_IMAGE_POSITION)}
                      onChange={setCoverPositionY}
                    />
                    <CropControl
                      label={t('cropZoom')}
                      min={1}
                      max={2}
                      step={0.05}
                      value={valueOrDefault(coverScale, DEFAULT_IMAGE_SCALE)}
                      onChange={setCoverScale}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
