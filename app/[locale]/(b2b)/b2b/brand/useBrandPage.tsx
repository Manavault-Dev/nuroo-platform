'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePlanGate } from '@/lib/b2b/planGate'
import { useBranding, type OrgBranding } from '@/lib/b2b/brandingContext'
import { getCurrentUser } from '@/lib/b2b/authClient'
import {
  DEFAULT_PRESET_ID,
  cssVariablesToTokens,
  resolvePreset,
  tokensToCssVariables,
} from '@/lib/b2b/themePresets'
import { type FullThemeTokens } from '@/lib/b2b/themePresets'
import { type PresetId } from '@/lib/b2b/types'
import { extractDominantColor, fileToDataUrl } from '@/lib/b2b/colorExtraction'
import { buildThemeFromColor, findClosestPreset } from '@/lib/b2b/themeGenerator'
import { isColorSuitable } from '@/lib/b2b/colorUtils'
import {
  DEFAULT_IMAGE_POSITION,
  DEFAULT_IMAGE_SCALE,
  valueOrDefault,
  imageCropStyle,
} from './brandHelpers'

export function useBrandPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { profile, isLoading } = useAuth()
  const { branding, updateBranding } = useBranding()
  const { isBusiness } = usePlanGate()
  const t = useTranslations('b2b.pages.brand')

  const currentOrgId = searchParams.get('orgId') || profile?.organizations?.[0]?.orgId || undefined
  const currentOrg =
    profile?.organizations?.find((o) => o.orgId === currentOrgId) || profile?.organizations?.[0]
  const isAdmin = currentOrg?.role === 'admin'

  const [form, setForm] = useState<OrgBranding>({})
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const initialized = useRef(false)

  // Auto-theme state
  const [generatedTokens, setGeneratedTokens] = useState<FullThemeTokens | null>(null)
  const [extractedColor, setExtractedColor] = useState<string | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [extractError, setExtractError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isLoading && !getCurrentUser()) {
      router.push('/b2b/login')
    }
  }, [isLoading, router])

  // Branding is only for nuroo_business — redirect specialists away
  useEffect(() => {
    if (!isLoading && profile && !isBusiness) {
      router.replace(currentOrgId ? `/b2b?orgId=${currentOrgId}` : '/b2b')
    }
  }, [isLoading, profile, isBusiness, currentOrgId, router])

  useEffect(() => {
    if (!isLoading && profile && !isAdmin) {
      router.push(currentOrgId ? `/b2b?orgId=${currentOrgId}` : '/b2b')
    }
  }, [isLoading, profile, isAdmin, currentOrgId, router])

  useEffect(() => {
    if (!initialized.current && branding) {
      setForm(branding)
      initialized.current = true
    } else if (!initialized.current && !branding && currentOrg) {
      setForm({ name: currentOrg.orgName })
      initialized.current = true
    }
  }, [branding, currentOrg])

  const set =
    (key: keyof OrgBranding) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }))

  const setPresetId = (presetId: PresetId) => {
    // Selecting a preset clears the generated theme
    setGeneratedTokens(null)
    setExtractedColor(null)
    setExtractError(null)
    setForm((f) => ({ ...f, presetId, generatedThemeTokens: null }))
  }

  const setNumber = (key: keyof OrgBranding) => (value: number) => {
    setForm((f) => ({ ...f, [key]: value }))
  }

  const resetCoverImage = () => {
    setForm((f) => ({
      ...f,
      coverImage: null,
      coverPositionX: null,
      coverPositionY: null,
      coverScale: null,
    }))
  }

  const resetLogoImage = () => {
    setGeneratedTokens(null)
    setExtractedColor(null)
    setExtractError(null)
    setForm((f) => ({
      ...f,
      logo: null,
      logoPositionX: null,
      logoPositionY: null,
      logoScale: null,
      generatedThemeTokens: null,
      presetId: f.presetId ?? DEFAULT_PRESET_ID,
    }))
  }

  // ── File upload handler ───────────────────────────────────────────────────

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await fileToDataUrl(file)
      setForm((f) => ({
        ...f,
        logo: dataUrl,
        logoPositionX: DEFAULT_IMAGE_POSITION,
        logoPositionY: DEFAULT_IMAGE_POSITION,
        logoScale: DEFAULT_IMAGE_SCALE,
      }))
      setExtractError(null)
    } catch {
      // ignore
    }
    // Reset file input so the same file can be re-selected
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // ── Auto-generate theme from logo ────────────────────────────────────────

  const handleGenerateTheme = async () => {
    const logoSrc = form.logo?.trim()
    if (!logoSrc) {
      setExtractError(t('noLogoError'))
      return
    }
    setExtracting(true)
    setExtractError(null)
    try {
      const color = await extractDominantColor(logoSrc)

      if (!color || !isColorSuitable(color)) {
        // Fall back to the closest preset instead of failing silently
        const closest = color ? findClosestPreset(color) : DEFAULT_PRESET_ID
        setPresetId(closest)
        setExtractError(t('extractFallback'))
        return
      }

      const tokens = buildThemeFromColor(color)
      if (!tokens) {
        setExtractError(t('extractFallback'))
        const closest = findClosestPreset(color)
        setPresetId(closest)
        return
      }

      setExtractedColor(color)
      setGeneratedTokens(tokens)
      const cssVars = tokensToCssVariables(tokens)
      setForm((f) => ({ ...f, presetId: null, generatedThemeTokens: cssVars }))
    } catch {
      setExtractError(t('extractError'))
    } finally {
      setExtracting(false)
    }
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setSaved(false)
    setSaveError(null)
    try {
      await updateBranding({
        name: form.name?.trim() || null,
        description: form.description?.trim() || null,
        primaryColor: null,
        logo: form.logo?.trim() || null,
        logoPositionX: form.logo?.trim()
          ? valueOrDefault(form.logoPositionX, DEFAULT_IMAGE_POSITION)
          : null,
        logoPositionY: form.logo?.trim()
          ? valueOrDefault(form.logoPositionY, DEFAULT_IMAGE_POSITION)
          : null,
        logoScale: form.logo?.trim() ? valueOrDefault(form.logoScale, DEFAULT_IMAGE_SCALE) : null,
        coverImage: form.coverImage?.trim() || null,
        coverPositionX: form.coverImage?.trim()
          ? valueOrDefault(form.coverPositionX, DEFAULT_IMAGE_POSITION)
          : null,
        coverPositionY: form.coverImage?.trim()
          ? valueOrDefault(form.coverPositionY, DEFAULT_IMAGE_POSITION)
          : null,
        coverScale: form.coverImage?.trim()
          ? valueOrDefault(form.coverScale, DEFAULT_IMAGE_SCALE)
          : null,
        // If we have a generated theme, save/preserve it; otherwise save the chosen preset.
        presetId:
          generatedTokens || form.generatedThemeTokens
            ? null
            : (form.presetId ?? DEFAULT_PRESET_ID),
        generatedThemeTokens: generatedTokens
          ? tokensToCssVariables(generatedTokens)
          : (form.generatedThemeTokens ?? null),
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('saveError'))
    } finally {
      setSaving(false)
    }
  }

  const previewName = form.name || currentOrg?.orgName || ''

  // Active tokens for preview: generated > preset
  const savedGeneratedTokens = cssVariablesToTokens(form.generatedThemeTokens)
  const activeGeneratedTokens = generatedTokens ?? savedGeneratedTokens
  const activeTokens: FullThemeTokens = activeGeneratedTokens ?? resolvePreset(form.presetId).tokens
  const activePresetId = activeGeneratedTokens ? null : (form.presetId ?? DEFAULT_PRESET_ID)
  const previewColor = activeTokens[500]

  const coverCropStyle = imageCropStyle(form.coverPositionX, form.coverPositionY, form.coverScale)
  const logoCropStyle = imageCropStyle(form.logoPositionX, form.logoPositionY, form.logoScale)

  return {
    router,
    searchParams,
    profile,
    isLoading,
    branding,
    updateBranding,
    isBusiness,
    t,
    currentOrgId,
    currentOrg,
    isAdmin,
    form,
    setForm,
    saving,
    setSaving,
    saved,
    setSaved,
    saveError,
    setSaveError,
    initialized,
    generatedTokens,
    setGeneratedTokens,
    extractedColor,
    setExtractedColor,
    extracting,
    setExtracting,
    extractError,
    setExtractError,
    fileInputRef,
    set,
    setPresetId,
    setNumber,
    resetCoverImage,
    resetLogoImage,
    handleFileUpload,
    handleGenerateTheme,
    handleSubmit,
    previewName,
    savedGeneratedTokens,
    activeGeneratedTokens,
    activeTokens,
    activePresetId,
    previewColor,
    coverCropStyle,
    logoCropStyle,
  }
}

export type BrandCtx = ReturnType<typeof useBrandPage>
