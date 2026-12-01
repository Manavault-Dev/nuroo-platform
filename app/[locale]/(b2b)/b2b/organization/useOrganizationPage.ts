'use client'

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useSearchParams } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { getCurrentUser, getIdToken } from '@/lib/b2b/authClient'
import { useAuth } from '@/lib/b2b/AuthContext'
import { apiClient } from '@/lib/b2b/api'
import { COUNTRIES } from '@/lib/b2b/countries'
import {
  DEFAULT_IMAGE_POSITION,
  DEFAULT_IMAGE_SCALE,
  valueOrDefault,
  isValidImageSource,
} from './organizationHelpers'

export function useOrganizationPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { profile, isLoading, currentOrgId: authOrgId, updateProfile } = useAuth()
  const t = useTranslations('b2b.pages.organization')
  const locale = useLocale()

  // Basic info
  const [orgName, setOrgName] = useState('')
  const [country, setCountry] = useState('')
  const [city, setCity] = useState('')
  const [categories, setCategories] = useState<string[]>([])

  // Marketplace profile
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [coverImageUrl, setCoverImageUrl] = useState('')
  const [logoPositionX, setLogoPositionX] = useState<number | null>(null)
  const [logoPositionY, setLogoPositionY] = useState<number | null>(null)
  const [logoScale, setLogoScale] = useState<number | null>(null)
  const [coverPositionX, setCoverPositionX] = useState<number | null>(null)
  const [coverPositionY, setCoverPositionY] = useState<number | null>(null)
  const [coverScale, setCoverScale] = useState<number | null>(null)
  const [isPublicMarketplaceEnabled, setIsPublicMarketplaceEnabled] = useState(false)
  const [galleryPhotos, setGalleryPhotos] = useState<string[]>([])
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const galleryInputRef = useRef<HTMLInputElement | null>(null)

  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState<'logo' | 'cover' | null>(null)
  const [uploadedImages, setUploadedImages] = useState<Set<string>>(new Set())
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  // Reviews
  type AdminReview = {
    id: string
    authorId: string
    authorName: string
    rating: number
    text: string
    status: 'published' | 'removed'
    createdAt: string
    isVerifiedEnrollment: boolean
  }
  const [reviews, setReviews] = useState<AdminReview[]>([])
  const [reviewCount, setReviewCount] = useState(0)
  const [averageRating, setAverageRating] = useState(0)
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [reviewsError, setReviewsError] = useState('')
  const [togglingReview, setTogglingReview] = useState<string | null>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)

  const currentOrg =
    profile?.organizations?.find((org) => org.orgId === (searchParams.get('orgId') || authOrgId)) ||
    profile?.organizations?.[0]
  const currentOrgId = currentOrg?.orgId
  const isAdmin = currentOrg?.role === 'admin'

  useEffect(() => {
    if (!isLoading && !getCurrentUser()) router.push('/b2b/login')
  }, [isLoading, router])

  useEffect(() => {
    if (!isLoading && profile) {
      if (!profile.organizations?.length) {
        router.push('/b2b/onboarding')
        return
      }
      if (!isAdmin) {
        router.push(
          profile.organizations[0] ? `/b2b?orgId=${profile.organizations[0].orgId}` : '/b2b'
        )
      }
    }
  }, [isLoading, profile, isAdmin, router])

  useEffect(() => {
    if (!currentOrg) return
    const o = currentOrg as any
    setOrgName(currentOrg.orgName)
    setCountry(o.country || '')
    setCity(o.city || '')
    setCategories(o.categories || [])
    setDescription(o.description || '')
    setAddress(o.address || '')
    setContactPhone(o.contactPhone || '')
    setWhatsappNumber(o.whatsappNumber || '')
    setWebsiteUrl(o.websiteUrl || '')
    setLogoUrl(o.logoUrl || '')
    setCoverImageUrl(o.coverImageUrl || '')
    setLogoPositionX(o.logoPositionX ?? null)
    setLogoPositionY(o.logoPositionY ?? null)
    setLogoScale(o.logoScale ?? null)
    setCoverPositionX(o.coverPositionX ?? null)
    setCoverPositionY(o.coverPositionY ?? null)
    setCoverScale(o.coverScale ?? null)
    setIsPublicMarketplaceEnabled(o.isPublicMarketplaceEnabled ?? false)
    // NOTE: galleryPhotos is intentionally NOT set here.
    // The profile cache never includes photos[], so syncing from currentOrg
    // would reset the gallery to [] every time the profile updates (e.g. after save).
    // Photos are loaded once by the separate apiClient.getOrgDetails() effect below.
  }, [currentOrg])

  // Load full org data (incl. photos[]) from backend — profile cache doesn't include gallery
  useEffect(() => {
    if (!currentOrgId || !isAdmin) return
    apiClient
      .getOrgDetails(currentOrgId)
      .then((org) => {
        if (Array.isArray(org.photos)) setGalleryPhotos(org.photos)
      })
      .catch(() => {
        /* silent — fallback to profile cache */
      })
  }, [currentOrgId, isAdmin])

  // Load reviews when org is known
  useEffect(() => {
    if (!currentOrgId || !isAdmin) return
    setReviewsLoading(true)
    apiClient
      .getOrgReviewsAdmin(currentOrgId)
      .then((res) => {
        setReviews(res.reviews as AdminReview[])
        setReviewCount(res.reviewCount)
        setAverageRating(res.averageRating)
      })
      .catch(() => setReviewsError('Не удалось загрузить отзывы'))
      .finally(() => setReviewsLoading(false))
  }, [currentOrgId, isAdmin])

  const handleToggleReviewStatus = async (review: AdminReview) => {
    if (!currentOrgId) return
    const next = review.status === 'published' ? 'removed' : 'published'
    setTogglingReview(review.id)
    try {
      await apiClient.updateReviewStatus(currentOrgId, review.id, next)
      setReviews((prev) => prev.map((r) => (r.id === review.id ? { ...r, status: next } : r)))
      // Recalculate displayed aggregate
      const published = reviews
        .map((r) => (r.id === review.id ? { ...r, status: next } : r))
        .filter((r) => r.status === 'published')
      setReviewCount(published.length)
      setAverageRating(
        published.length > 0
          ? Math.round((published.reduce((s, r) => s + r.rating, 0) / published.length) * 10) / 10
          : 0
      )
    } catch {
      setReviewsError('Не удалось обновить статус отзыва')
    } finally {
      setTogglingReview(null)
    }
  }

  const toggleCategory = (cat: string) =>
    setCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]))

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!currentOrgId || !currentOrg) return

    // Validate URL if provided
    if (websiteUrl && !/^https?:\/\/.+/.test(websiteUrl)) {
      setError(t('invalidUrl'))
      return
    }
    if (logoUrl && !isValidImageSource(logoUrl)) {
      setError(t('invalidImageSource'))
      return
    }
    if (coverImageUrl && !isValidImageSource(coverImageUrl)) {
      setError(t('invalidImageSource'))
      return
    }

    const o = currentOrg as any
    const updates: Record<string, unknown> = {}

    const nextName = orgName.trim()
    if (nextName && nextName !== currentOrg.orgName) updates.name = nextName
    const nextCountry = country.trim()
    if (nextCountry !== (o.country || '')) updates.country = nextCountry
    const nextCity = city.trim()
    if (nextCity !== (o.city || '')) updates.city = nextCity
    const prevCats: string[] = o.categories || []
    if (JSON.stringify([...categories].sort()) !== JSON.stringify([...prevCats].sort()))
      updates.categories = categories

    if (description.trim() !== (o.description || '')) updates.description = description.trim()
    if (address.trim() !== (o.address || '')) updates.address = address.trim()
    if (contactPhone.trim() !== (o.contactPhone || '')) updates.contactPhone = contactPhone.trim()
    if (whatsappNumber.trim() !== (o.whatsappNumber || ''))
      updates.whatsappNumber = whatsappNumber.trim()
    if (websiteUrl.trim() !== (o.websiteUrl || '')) updates.websiteUrl = websiteUrl.trim()
    if (logoUrl.trim() !== (o.logoUrl || '')) updates.logoUrl = logoUrl.trim()
    if (coverImageUrl.trim() !== (o.coverImageUrl || ''))
      updates.coverImageUrl = coverImageUrl.trim()
    if (
      valueOrDefault(logoPositionX, DEFAULT_IMAGE_POSITION) !==
      valueOrDefault(o.logoPositionX, DEFAULT_IMAGE_POSITION)
    )
      updates.logoPositionX = logoUrl.trim()
        ? valueOrDefault(logoPositionX, DEFAULT_IMAGE_POSITION)
        : null
    if (
      valueOrDefault(logoPositionY, DEFAULT_IMAGE_POSITION) !==
      valueOrDefault(o.logoPositionY, DEFAULT_IMAGE_POSITION)
    )
      updates.logoPositionY = logoUrl.trim()
        ? valueOrDefault(logoPositionY, DEFAULT_IMAGE_POSITION)
        : null
    if (
      valueOrDefault(logoScale, DEFAULT_IMAGE_SCALE) !==
      valueOrDefault(o.logoScale, DEFAULT_IMAGE_SCALE)
    )
      updates.logoScale = logoUrl.trim() ? valueOrDefault(logoScale, DEFAULT_IMAGE_SCALE) : null
    if (
      valueOrDefault(coverPositionX, DEFAULT_IMAGE_POSITION) !==
      valueOrDefault(o.coverPositionX, DEFAULT_IMAGE_POSITION)
    )
      updates.coverPositionX = coverImageUrl.trim()
        ? valueOrDefault(coverPositionX, DEFAULT_IMAGE_POSITION)
        : null
    if (
      valueOrDefault(coverPositionY, DEFAULT_IMAGE_POSITION) !==
      valueOrDefault(o.coverPositionY, DEFAULT_IMAGE_POSITION)
    )
      updates.coverPositionY = coverImageUrl.trim()
        ? valueOrDefault(coverPositionY, DEFAULT_IMAGE_POSITION)
        : null
    if (
      valueOrDefault(coverScale, DEFAULT_IMAGE_SCALE) !==
      valueOrDefault(o.coverScale, DEFAULT_IMAGE_SCALE)
    )
      updates.coverScale = coverImageUrl.trim()
        ? valueOrDefault(coverScale, DEFAULT_IMAGE_SCALE)
        : null
    if (isPublicMarketplaceEnabled !== (o.isPublicMarketplaceEnabled ?? false))
      updates.isPublicMarketplaceEnabled = isPublicMarketplaceEnabled

    if (Object.keys(updates).length === 0 || uploadingImage) return

    setSaving(true)
    setError('')
    setSuccess(false)

    try {
      const idToken = await getIdToken(true)
      if (!idToken) {
        router.push('/b2b/login')
        return
      }

      apiClient.setToken(idToken)
      const { org } = await apiClient.updateOrganization(currentOrgId, updates as any)

      updateProfile((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          organizations: prev.organizations.map((item) =>
            item.orgId === org.id
              ? {
                  ...item,
                  orgName: org.name,
                  country: org.country ?? null,
                  city: org.city ?? null,
                  categories: org.categories ?? null,
                  description: org.description ?? null,
                  address: org.address ?? null,
                  contactPhone: org.contactPhone ?? null,
                  whatsappNumber: org.whatsappNumber ?? null,
                  websiteUrl: org.websiteUrl ?? null,
                  logoUrl: org.logoUrl ?? null,
                  coverImageUrl: org.coverImageUrl ?? null,
                  logoPositionX: org.logoPositionX ?? null,
                  logoPositionY: org.logoPositionY ?? null,
                  logoScale: org.logoScale ?? null,
                  coverPositionX: org.coverPositionX ?? null,
                  coverPositionY: org.coverPositionY ?? null,
                  coverScale: org.coverScale ?? null,
                  isPublicMarketplaceEnabled: org.isPublicMarketplaceEnabled ?? false,
                }
              : item
          ),
        }
      })

      setOrgName(org.name)
      setCountry(org.country || '')
      setCity(org.city || '')
      setCategories(org.categories || [])
      setDescription(org.description || '')
      setAddress(org.address || '')
      setContactPhone(org.contactPhone || '')
      setWhatsappNumber(org.whatsappNumber || '')
      setWebsiteUrl(org.websiteUrl || '')
      setLogoUrl(org.logoUrl || '')
      setCoverImageUrl(org.coverImageUrl || '')
      setLogoPositionX(org.logoPositionX ?? null)
      setLogoPositionY(org.logoPositionY ?? null)
      setLogoScale(org.logoScale ?? null)
      setCoverPositionX(org.coverPositionX ?? null)
      setCoverPositionY(org.coverPositionY ?? null)
      setCoverScale(org.coverScale ?? null)
      setIsPublicMarketplaceEnabled(org.isPublicMarketplaceEnabled ?? false)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('updateError'))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteOrg = async () => {
    if (!currentOrgId) return
    setDeleting(true)
    setDeleteError('')
    try {
      const idToken = await getIdToken(true)
      if (!idToken) {
        router.push('/b2b/login')
        return
      }
      apiClient.setToken(idToken)
      await apiClient.deleteOrganization(currentOrgId)
      updateProfile((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          organizations: prev.organizations.filter((item) => item.orgId !== currentOrgId),
        }
      })
      router.push('/b2b/onboarding')
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : t('deleteOrgError'))
      setShowDeleteConfirm(false)
    } finally {
      setDeleting(false)
    }
  }

  const handleImageUpload =
    (
      kind: 'logo' | 'cover',
      setter: (value: string) => void,
      inputRef: React.RefObject<HTMLInputElement | null>
    ) =>
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      if (!file) return

      try {
        if (!currentOrgId) return
        const idToken = await getIdToken(true)
        if (!idToken) {
          router.push('/b2b/login')
          return
        }

        setUploadingImage(kind)
        apiClient.setToken(idToken)
        const { url } = await apiClient.uploadOrganizationImage(currentOrgId, file, kind)
        const defaultCrop =
          kind === 'logo'
            ? {
                logoUrl: url,
                logoPositionX: DEFAULT_IMAGE_POSITION,
                logoPositionY: DEFAULT_IMAGE_POSITION,
                logoScale: DEFAULT_IMAGE_SCALE,
              }
            : {
                coverImageUrl: url,
                coverPositionX: DEFAULT_IMAGE_POSITION,
                coverPositionY: DEFAULT_IMAGE_POSITION,
                coverScale: DEFAULT_IMAGE_SCALE,
              }
        const { org } = await apiClient.updateOrganization(currentOrgId, defaultCrop)

        setter(url)
        if (kind === 'logo') {
          setLogoPositionX(DEFAULT_IMAGE_POSITION)
          setLogoPositionY(DEFAULT_IMAGE_POSITION)
          setLogoScale(DEFAULT_IMAGE_SCALE)
        } else {
          setCoverPositionX(DEFAULT_IMAGE_POSITION)
          setCoverPositionY(DEFAULT_IMAGE_POSITION)
          setCoverScale(DEFAULT_IMAGE_SCALE)
        }
        setUploadedImages((prev) => new Set(prev).add(kind))
        updateProfile((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            organizations: prev.organizations.map((item) =>
              item.orgId === org.id
                ? {
                    ...item,
                    orgName: org.name,
                    country: org.country ?? null,
                    city: org.city ?? null,
                    categories: org.categories ?? null,
                    description: org.description ?? null,
                    address: org.address ?? null,
                    contactPhone: org.contactPhone ?? null,
                    whatsappNumber: org.whatsappNumber ?? null,
                    websiteUrl: org.websiteUrl ?? null,
                    logoUrl: org.logoUrl ?? null,
                    coverImageUrl: org.coverImageUrl ?? null,
                    logoPositionX: org.logoPositionX ?? null,
                    logoPositionY: org.logoPositionY ?? null,
                    logoScale: org.logoScale ?? null,
                    coverPositionX: org.coverPositionX ?? null,
                    coverPositionY: org.coverPositionY ?? null,
                    coverScale: org.coverScale ?? null,
                    isPublicMarketplaceEnabled: org.isPublicMarketplaceEnabled ?? false,
                  }
                : item
            ),
          }
        })
        setError('')
      } catch (err) {
        setError(err instanceof Error ? err.message : t('imageUploadError'))
      } finally {
        setUploadingImage(null)
        if (inputRef.current) inputRef.current.value = ''
      }
    }

  const handleGalleryUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (!files.length || !currentOrgId) return
    if (galleryPhotos.length + files.length > 8) {
      setError('Максимум 8 фото в галерее')
      return
    }
    try {
      const idToken = await getIdToken(true)
      if (!idToken) {
        router.push('/b2b/login')
        return
      }
      apiClient.setToken(idToken)
      setUploadingPhoto(true)
      const urls: string[] = []
      for (const file of files) {
        const { url } = await apiClient.uploadOrganizationImage(currentOrgId, file, 'photo')
        urls.push(url)
      }
      setGalleryPhotos((prev) => [...prev, ...urls])
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки фото')
    } finally {
      setUploadingPhoto(false)
      if (galleryInputRef.current) galleryInputRef.current.value = ''
    }
  }

  const removeGalleryPhoto = async (url: string) => {
    if (!currentOrgId) return
    setGalleryPhotos((prev) => prev.filter((p) => p !== url))
    try {
      const idToken = await getIdToken(true)
      if (!idToken) return
      apiClient.setToken(idToken)
      await apiClient.removeOrgPhoto(currentOrgId, url)
    } catch {
      // restore on error
      setGalleryPhotos((prev) => [...prev, url])
    }
  }

  const removeImage = async (kind: 'logo' | 'cover') => {
    if (!currentOrgId) return
    if (kind === 'logo') {
      setLogoUrl('')
      setLogoPositionX(null)
      setLogoPositionY(null)
      setLogoScale(null)
    } else {
      setCoverImageUrl('')
      setCoverPositionX(null)
      setCoverPositionY(null)
      setCoverScale(null)
    }

    try {
      const idToken = await getIdToken(true)
      if (!idToken) return
      apiClient.setToken(idToken)
      const field =
        kind === 'logo'
          ? { logoUrl: '', logoPositionX: null, logoPositionY: null, logoScale: null }
          : { coverImageUrl: '', coverPositionX: null, coverPositionY: null, coverScale: null }
      const { org } = await apiClient.updateOrganization(currentOrgId, field as any)
      updateProfile((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          organizations: prev.organizations.map((item) =>
            item.orgId === org.id
              ? {
                  ...item,
                  logoUrl: org.logoUrl ?? null,
                  coverImageUrl: org.coverImageUrl ?? null,
                  logoPositionX: org.logoPositionX ?? null,
                  logoPositionY: org.logoPositionY ?? null,
                  logoScale: org.logoScale ?? null,
                  coverPositionX: org.coverPositionX ?? null,
                  coverPositionY: org.coverPositionY ?? null,
                  coverScale: org.coverScale ?? null,
                }
              : item
          ),
        }
      })
    } catch {
      // non-critical, local state already cleared
    }
  }

  const resetImageCrop = (kind: 'logo' | 'cover') => {
    if (kind === 'logo') {
      setLogoPositionX(DEFAULT_IMAGE_POSITION)
      setLogoPositionY(DEFAULT_IMAGE_POSITION)
      setLogoScale(DEFAULT_IMAGE_SCALE)
      return
    }

    setCoverPositionX(DEFAULT_IMAGE_POSITION)
    setCoverPositionY(DEFAULT_IMAGE_POSITION)
    setCoverScale(DEFAULT_IMAGE_SCALE)
  }

  const inputCls =
    'w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-50 disabled:text-gray-500'
  const iconInputCls =
    'flex-1 px-3 py-2.5 text-sm focus:outline-none disabled:text-gray-500 bg-transparent'
  const countryOptions = COUNTRIES.map((c) => ({
    value: c.code,
    label: locale === 'ru' ? c.ru : locale === 'ky' ? c.ky : c.en,
  }))

  return {
    router,
    searchParams,
    profile,
    isLoading,
    authOrgId,
    updateProfile,
    t,
    locale,
    orgName,
    setOrgName,
    country,
    setCountry,
    city,
    setCity,
    categories,
    setCategories,
    description,
    setDescription,
    address,
    setAddress,
    contactPhone,
    setContactPhone,
    whatsappNumber,
    setWhatsappNumber,
    websiteUrl,
    setWebsiteUrl,
    logoUrl,
    setLogoUrl,
    coverImageUrl,
    setCoverImageUrl,
    logoPositionX,
    setLogoPositionX,
    logoPositionY,
    setLogoPositionY,
    logoScale,
    setLogoScale,
    coverPositionX,
    setCoverPositionX,
    coverPositionY,
    setCoverPositionY,
    coverScale,
    setCoverScale,
    isPublicMarketplaceEnabled,
    setIsPublicMarketplaceEnabled,
    galleryPhotos,
    setGalleryPhotos,
    uploadingPhoto,
    setUploadingPhoto,
    galleryInputRef,
    saving,
    setSaving,
    uploadingImage,
    setUploadingImage,
    uploadedImages,
    setUploadedImages,
    success,
    setSuccess,
    error,
    setError,
    showDeleteConfirm,
    setShowDeleteConfirm,
    deleting,
    setDeleting,
    deleteError,
    setDeleteError,
    reviews,
    setReviews,
    reviewCount,
    setReviewCount,
    averageRating,
    setAverageRating,
    reviewsLoading,
    setReviewsLoading,
    reviewsError,
    setReviewsError,
    togglingReview,
    setTogglingReview,
    logoInputRef,
    coverInputRef,
    currentOrg,
    currentOrgId,
    isAdmin,
    handleToggleReviewStatus,
    toggleCategory,
    handleSubmit,
    handleDeleteOrg,
    handleImageUpload,
    handleGalleryUpload,
    removeGalleryPhoto,
    removeImage,
    resetImageCrop,
    inputCls,
    iconInputCls,
    countryOptions,
  }
}

export type OrganizationCtx = ReturnType<typeof useOrganizationPage>
