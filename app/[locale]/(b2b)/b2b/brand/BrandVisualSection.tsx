'use client'

import {
  Palette,
  Loader2,
  Image as ImageIcon,
  CheckCircle2,
  RotateCcw,
  Upload,
  Sparkles,
  AlertCircle,
} from 'lucide-react'
import type { BrandCtx } from './useBrandPage'
import {
  DEFAULT_IMAGE_POSITION,
  DEFAULT_IMAGE_SCALE,
  valueOrDefault,
  CropControl,
} from './brandHelpers'

export function BrandVisualSection({ ctx }: { ctx: BrandCtx }) {
  const {
    coverCropStyle,
    extractError,
    extractedColor,
    extracting,
    fileInputRef,
    form,
    generatedTokens,
    handleFileUpload,
    handleGenerateTheme,
    logoCropStyle,
    resetCoverImage,
    resetLogoImage,
    set,
    setNumber,
    t,
  } = ctx

  return (
    <>
      {/* Visual */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <Palette className="w-4 h-4 text-primary-600" />
          <h3 className="text-base font-semibold text-gray-900">{t('sectionVisual')}</h3>
        </div>

        {/* Logo field */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            <ImageIcon className="w-3.5 h-3.5 inline mr-1 text-gray-400" />
            {t('fieldLogo')}
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={form.logo?.startsWith('data:') ? '' : (form.logo ?? '')}
              onChange={set('logo')}
              placeholder={t('logoPlaceholder')}
              className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
            {/* File upload button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={t('logoFile')}
              className="flex items-center gap-1.5 px-3 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-600 bg-white hover:bg-gray-50 transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              {t('uploadLogo')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>
          {form.logo?.startsWith('data:') && (
            <p className="mt-1 text-xs text-gray-500">{t('logoFileLoaded')}</p>
          )}
          {!form.logo?.startsWith('data:') && (
            <p className="mt-1 text-xs text-gray-500">{t('logoHint')}</p>
          )}

          {form.logo && (
            <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-500">
                  {t('logoCrop')}
                </p>
                <button
                  type="button"
                  onClick={resetLogoImage}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t('resetCrop')}
                </button>
              </div>
              <div className="mb-4 flex justify-center">
                {/* Shadow on outer wrapper; clip on inner — fixes Safari overflow-hidden bug */}
                <div className="rounded-2xl shadow-sm">
                  <div className="relative h-20 w-20 overflow-hidden rounded-2xl border border-gray-200 bg-white [transform:translateZ(0)]">
                    <img
                      src={form.logo}
                      alt=""
                      className="absolute inset-0"
                      style={logoCropStyle}
                    />
                  </div>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <CropControl
                  label={t('cropHorizontal')}
                  min={0}
                  max={100}
                  value={valueOrDefault(form.logoPositionX, DEFAULT_IMAGE_POSITION)}
                  onChange={setNumber('logoPositionX')}
                />
                <CropControl
                  label={t('cropVertical')}
                  min={0}
                  max={100}
                  value={valueOrDefault(form.logoPositionY, DEFAULT_IMAGE_POSITION)}
                  onChange={setNumber('logoPositionY')}
                />
                <CropControl
                  label={t('cropZoom')}
                  min={1}
                  max={2}
                  step={0.05}
                  value={valueOrDefault(form.logoScale, DEFAULT_IMAGE_SCALE)}
                  onChange={setNumber('logoScale')}
                />
              </div>
            </div>
          )}
        </div>

        {/* ── Auto-generate theme from logo ──────────────────────────────── */}
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-primary-500" />
                {t('generateThemeTitle')}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">{t('generateThemeHint')}</p>
            </div>
            <button
              type="button"
              onClick={handleGenerateTheme}
              disabled={extracting || !form.logo}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl border transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-white border-gray-200 text-gray-700 hover:bg-gray-100"
            >
              {extracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('generating')}
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {t('generateThemeBtn')}
                </>
              )}
            </button>
          </div>

          {/* Generated theme status */}
          {generatedTokens && extractedColor && (
            <div className="flex items-center gap-2 text-xs text-green-700 bg-green-50 border border-green-200 rounded-xl px-3 py-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t('generatedFrom')}</span>
              <span
                className="inline-block w-3.5 h-3.5 rounded-full border border-white shadow-sm shrink-0"
                style={{ background: extractedColor }}
              />
              <span className="font-mono">{extractedColor}</span>
            </div>
          )}

          {extractError && (
            <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {extractError}
            </div>
          )}
        </div>

        {/* Cover image */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            <ImageIcon className="w-3.5 h-3.5 inline mr-1 text-gray-400" />
            {t('fieldCover')}
          </label>
          <input
            type="url"
            value={form.coverImage ?? ''}
            onChange={set('coverImage')}
            placeholder={t('coverPlaceholder')}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
          {form.coverImage && (
            <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-500">
                  {t('coverCrop')}
                </p>
                <button
                  type="button"
                  onClick={resetCoverImage}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t('resetCrop')}
                </button>
              </div>
              <div className="relative mb-4 h-36 overflow-hidden rounded-2xl border border-gray-200 bg-slate-900 shadow-sm">
                <img
                  src={form.coverImage}
                  alt=""
                  className="h-full w-full object-cover"
                  style={coverCropStyle}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <CropControl
                  label={t('cropHorizontal')}
                  min={0}
                  max={100}
                  value={valueOrDefault(form.coverPositionX, DEFAULT_IMAGE_POSITION)}
                  onChange={setNumber('coverPositionX')}
                />
                <CropControl
                  label={t('cropVertical')}
                  min={0}
                  max={100}
                  value={valueOrDefault(form.coverPositionY, DEFAULT_IMAGE_POSITION)}
                  onChange={setNumber('coverPositionY')}
                />
                <CropControl
                  label={t('cropZoom')}
                  min={1}
                  max={2}
                  step={0.05}
                  value={valueOrDefault(form.coverScale, DEFAULT_IMAGE_SCALE)}
                  onChange={setNumber('coverScale')}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
