'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useSearchParams } from 'next/navigation'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient, type Branch } from '@/lib/b2b/api'
import { FormData } from './newCohortHelpers'
import { imagePreviewUrl, releasePreviewUrl } from '@/lib/b2b/previewUrl'

export function useNewCohortPage() {
  const searchParams = useSearchParams()
  const orgId = searchParams.get('orgId') ?? ''
  const router = useRouter()
  const { isAdmin, isSpecialist, isLoading: authLoading } = usePageAuth()

  const [branches, setBranches] = useState<Branch[]>([])

  const [form, setForm] = useState<FormData>({
    title: '',
    description: '',
    branchId: '',
    category: '',
    format: 'offline',
    targetAudience: 'children',
    startDate: '',
    endDate: '',
    price: '0',
    currency: 'KGS',
    maxParticipants: '20',
    ageMin: '',
    ageMax: '',
    scheduleType: 'manual',
    weekdays: [1, 3, 5],
    recStartTime: '09:00',
    recEndTime: '10:00',
    repeatUntil: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!orgId) return
    apiClient
      .getBranches(orgId)
      .then((res) => setBranches(res.branches ?? []))
      .catch(() => setBranches([]))
  }, [orgId])

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Только изображения: JPG, PNG, WebP')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Файл слишком большой. Максимум 8 МБ')
      return
    }
    const preview = imagePreviewUrl(file)
    if (!preview) {
      setError('Только изображения: JPG, PNG, WebP')
      return
    }
    releasePreviewUrl(coverPreview)
    setCoverFile(file)
    setCoverPreview(preview)
  }

  const removeCover = () => {
    releasePreviewUrl(coverPreview)
    setCoverFile(null)
    setCoverPreview(null)
    if (coverInputRef.current) coverInputRef.current.value = ''
  }

  const set =
    (key: keyof FormData) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const toggleWeekday = (n: number) => {
    setForm((prev) => ({
      ...prev,
      weekdays: prev.weekdays.includes(n)
        ? prev.weekdays.filter((d) => d !== n)
        : [...prev.weekdays, n],
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId) return
    setError(null)
    setSaving(true)

    try {
      const ageMin = form.ageMin ? parseInt(form.ageMin) : null
      const ageMax = form.ageMax ? parseInt(form.ageMax) : null
      if (ageMin !== null && ageMax !== null && ageMin > ageMax) {
        setError('Возраст "от" не может быть больше возраста "до"')
        setSaving(false)
        return
      }
      if (form.endDate && form.startDate && form.endDate < form.startDate) {
        setError('Дата окончания не может быть раньше даты начала')
        setSaving(false)
        return
      }

      const body: Record<string, unknown> = {
        title: form.title.trim(),
        description: form.description.trim(),
        branchId: form.branchId || null,
        category: form.category.trim() || null,
        format: form.format,
        targetAudience: form.targetAudience,
        startDate: form.startDate,
        endDate: form.endDate,
        price: parseFloat(form.price) || 0,
        currency: form.currency,
        maxParticipants: parseInt(form.maxParticipants) || 20,
        ageMin,
        ageMax,
        scheduleType: form.scheduleType,
      }

      if (form.scheduleType === 'recurring') {
        if (form.weekdays.length === 0) {
          setError('Выберите хотя бы один день недели')
          setSaving(false)
          return
        }
        if (!form.repeatUntil) {
          setError('Укажите дату окончания расписания')
          setSaving(false)
          return
        }
        body.recurringTemplate = {
          weekdays: form.weekdays,
          startTime: form.recStartTime,
          endTime: form.recEndTime,
          repeatUntil: form.repeatUntil,
        }
      }

      const res = await apiClient.createCohort(orgId, body)
      const cohortId = res.cohort.id

      // Upload cover image if selected
      if (coverFile) {
        try {
          await apiClient.uploadCohortCover(orgId, cohortId, coverFile)
        } catch {
          // Non-fatal: cohort created, cover failed — redirect anyway
        }
      }

      router.push(`/b2b/courses/${cohortId}?orgId=${orgId}`)
    } catch (e: any) {
      setError(e.message || 'Не удалось создать группу')
      setSaving(false)
    }
  }

  return {
    searchParams,
    orgId,
    router,
    isAdmin,
    isSpecialist,
    authLoading,
    branches,
    setBranches,
    form,
    setForm,
    saving,
    setSaving,
    error,
    setError,
    coverFile,
    setCoverFile,
    coverPreview,
    setCoverPreview,
    coverInputRef,
    handleCoverChange,
    removeCover,
    set,
    toggleWeekday,
    handleSubmit,
  }
}

export type NewCohortCtx = ReturnType<typeof useNewCohortPage>
