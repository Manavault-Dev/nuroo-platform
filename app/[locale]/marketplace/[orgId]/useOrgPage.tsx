'use client'

import { useEffect, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { useParams } from 'next/navigation'
import { getIdToken } from '@/lib/b2b/authClient'
import { type ClaimContact } from './ClaimOrgModal'
import {
  BookingPayment,
  BookingReadiness,
  Branch,
  Org,
  Service,
  Slot,
  Specialist,
  Step,
  getDateRange,
  useUser,
  apiFetch,
} from '@/components/marketplace/org/orgPageModel'

export function useOrgPage() {
  const t = useTranslations('marketplace.orgPage')
  const { locale, orgId } = useParams<{ locale: string; orgId: string }>()
  const user = useUser()

  const [org, setOrg] = useState<Org | null>(null)
  const [coverIdx, setCoverIdx] = useState(0)
  const [specialists, setSpecialists] = useState<Specialist[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [readiness, setReadiness] = useState<BookingReadiness | null>(null)

  // "Connect this organization to Nuroo" — only shown to a signed-in user,
  // and only for listings that are actually unclaimed. Submitting a claim
  // never grants admin access by itself (reviewed internally later).
  const [claimState, setClaimState] = useState<{
    claimable: boolean
    myClaim: { id: string; status: string } | null
  } | null>(null)
  const [claimSubmitting, setClaimSubmitting] = useState(false)
  const [claimModalOpen, setClaimModalOpen] = useState(false)
  const [claimFormError, setClaimFormError] = useState<string | null>(null)

  // Admission request ("leave a request") form state
  const [requestModal, setRequestModal] = useState<{ branch: Branch | null } | null>(null)

  // Booking flow state
  const [step, setStep] = useState<Step>('specialist')
  const [selectedSpecialist, setSelectedSpecialist] = useState<Specialist | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [servicesLoading, setServicesLoading] = useState(false)
  const [selectedService, setSelectedService] = useState<Service | null>(null)
  const [dateOffset, setDateOffset] = useState(0)
  const [dates] = useState(() => getDateRange(0, 30))
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [slots, setSlots] = useState<Slot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null)
  const [booking, setBooking] = useState(false)
  const [payment, setPayment] = useState<BookingPayment | null>(null)
  const [bookError, setBookError] = useState<string | null>(null)

  // Load org + specialists + branches + booking readiness
  useEffect(() => {
    Promise.all([
      apiFetch<{ organizations?: Org[] }>('/api/organizations/public').then(
        (d) => d.organizations?.find((o) => o.id === orgId) ?? null
      ),
      apiFetch<{ ok: boolean; specialists: Specialist[] }>(
        `/marketplace/organizations/${orgId}/specialists`
      ).then((d) => d.specialists),
      apiFetch<{ ok: boolean; branches: Branch[] }>(`/marketplace/orgs/${orgId}/branches`)
        .then((d) => d.branches)
        .catch(() => [] as Branch[]),
      apiFetch<BookingReadiness>(`/marketplace/organizations/${orgId}/booking-readiness`).catch(
        () => null
      ),
    ])
      .then(([orgData, specs, branchList, readinessData]) => {
        if (!orgData) {
          setLoadError(t('loadError'))
          return
        }
        setOrg(orgData)
        setSpecialists(specs)
        setBranches(branchList)
        setReadiness(readinessData)
      })
      .catch(() => setLoadError(t('loadError')))
      .finally(() => setLoading(false))
  }, [orgId, t])

  // Load claim CTA state once the org id and the signed-in user are known
  useEffect(() => {
    if (!orgId || !user) {
      setClaimState(null)
      return
    }
    let cancelled = false
    ;(async () => {
      const token = await getIdToken()
      if (!token) return
      try {
        const res = await apiFetch<{
          claimable: boolean
          myClaim: { id: string; status: string } | null
        }>(`/orgs/${orgId}/claim`, { headers: { Authorization: `Bearer ${token}` } })
        if (!cancelled) setClaimState(res)
      } catch {
        if (!cancelled) setClaimState(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [orgId, user])

  const handleClaimOrg = useCallback(() => {
    if (!user) return
    setClaimFormError(null)
    setClaimModalOpen(true)
  }, [user])

  const handleSubmitClaim = useCallback(
    async (contact: ClaimContact) => {
      if (!user) return
      setClaimSubmitting(true)
      setClaimFormError(null)
      try {
        const token = await getIdToken()
        if (!token) return
        const res = await apiFetch<{ claimId: string; status: string }>(`/orgs/${orgId}/claim`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(contact),
        })
        setClaimState({ claimable: false, myClaim: { id: res.claimId, status: res.status } })
        setClaimModalOpen(false)
      } catch {
        setClaimFormError(t('claimError'))
      } finally {
        setClaimSubmitting(false)
      }
    },
    [user, orgId, t]
  )

  // Load services when specialist selected
  useEffect(() => {
    if (!selectedSpecialist) return
    let cancelled = false
    setServicesLoading(true)
    apiFetch<{ ok: boolean; services: Service[] }>(
      `/marketplace/organizations/${orgId}/specialists/${selectedSpecialist.id}/services`
    )
      .then((d) => {
        if (!cancelled) setServices(d.services)
      })
      .catch(() => {
        if (!cancelled) setServices([])
      })
      .finally(() => {
        if (!cancelled) setServicesLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedSpecialist, orgId])

  // Load slots when date selected
  useEffect(() => {
    if (!selectedDate || !selectedSpecialist) return
    let cancelled = false
    setSlotsLoading(true)
    const params = new URLSearchParams({ date: selectedDate, days: '1' })
    if (selectedService) params.set('serviceId', selectedService.id)
    apiFetch<{ ok: boolean; slots: Slot[] }>(
      `/marketplace/organizations/${orgId}/specialists/${selectedSpecialist.id}/slots?${params}`
    )
      .then((d) => {
        if (!cancelled) setSlots(d.slots)
      })
      .catch(() => {
        if (!cancelled) setSlots([])
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedDate, selectedSpecialist, selectedService, orgId])

  const handleSelectSpecialist = (spec: Specialist) => {
    setSelectedSpecialist(spec)
    setSelectedService(null)
    setSelectedSlot(null)
    setSelectedDate(null)
    setSlots([])
    setStep('service')
  }

  const handleSelectService = (svc: Service) => {
    setSelectedService(svc)
    setStep('slot')
  }

  const handleSelectSlot = (slot: Slot) => {
    setSelectedSlot(slot)
    setStep('confirm')
  }

  const handleBook = useCallback(async () => {
    if (!selectedSlot || !selectedSpecialist || !user) return
    setBooking(true)
    setBookError(null)
    try {
      const token = await getIdToken()
      if (!token) {
        setBookError(t('bookError'))
        return
      }
      const res = await apiFetch<{ payment?: BookingPayment | null }>(
        `/marketplace/organizations/${orgId}/bookings`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            specialistId: selectedSpecialist.id,
            serviceId: selectedService?.id ?? null,
            slotId: selectedSlot.id,
            date: selectedSlot.date,
            startTime: selectedSlot.startTime,
            endTime: selectedSlot.endTime,
          }),
        }
      )
      setPayment(res.payment ?? null)
      setStep('success')
    } catch (err: any) {
      if (err?.status === 409) {
        setBookError(t('slotTaken'))
      } else {
        setBookError(t('bookError'))
      }
    } finally {
      setBooking(false)
    }
  }, [selectedSlot, selectedSpecialist, selectedService, user, orgId, t])

  const visibleDates = dates.slice(dateOffset, dateOffset + 7)

  return {
    t,
    locale,
    orgId,
    user,
    org,
    setOrg,
    coverIdx,
    setCoverIdx,
    specialists,
    setSpecialists,
    branches,
    setBranches,
    loadError,
    setLoadError,
    loading,
    setLoading,
    readiness,
    setReadiness,
    claimState,
    setClaimState,
    claimSubmitting,
    setClaimSubmitting,
    claimModalOpen,
    setClaimModalOpen,
    claimFormError,
    setClaimFormError,
    requestModal,
    setRequestModal,
    step,
    setStep,
    selectedSpecialist,
    setSelectedSpecialist,
    services,
    setServices,
    servicesLoading,
    setServicesLoading,
    selectedService,
    setSelectedService,
    dateOffset,
    setDateOffset,
    dates,
    selectedDate,
    setSelectedDate,
    slots,
    setSlots,
    slotsLoading,
    setSlotsLoading,
    selectedSlot,
    setSelectedSlot,
    booking,
    setBooking,
    payment,
    setPayment,
    bookError,
    setBookError,
    handleClaimOrg,
    handleSubmitClaim,
    handleSelectSpecialist,
    handleSelectService,
    handleSelectSlot,
    handleBook,
    visibleDates,
  }
}

export type OrgCtx = ReturnType<typeof useOrgPage>
