'use client'

import { useEffect, useMemo, useState } from 'react'
import { getIdToken } from '@/lib/b2b/authClient'
import { API, PanelOrg, Specialist, Service, Slot, Step } from './bookingPanelHelpers'

export function useBookingPanel({
  org,
  locale,
  onClose,
}: {
  org: PanelOrg
  locale: string
  onClose: () => void
}) {
  const today = new Date()
  const todayStr = today.toISOString().split('T')[0]

  const [step, setStep] = useState<Step>('pick')
  const [specialists, setSpecialists] = useState<Specialist[]>([])
  const [selectedSpec, setSelectedSpec] = useState<Specialist | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [selectedService, setSelectedService] = useState<Service | null>(null)
  const [month, setMonth] = useState(today.getMonth())
  const [year, setYear] = useState(today.getFullYear())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [slots, setSlots] = useState<Slot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null)
  const [booking, setBooking] = useState(false)
  const [payment, setPayment] = useState<{
    paymentUrl: string
    dueAt: string
    amount: number
    currency: string
  } | null>(null)
  const [bookedSlot, setBookedSlot] = useState<Slot | null>(null)
  const [bookError, setBookError] = useState<string | null>(null)
  const [readiness, setReadiness] = useState<{
    isBookable: boolean
    hasSpecialist: boolean
    hasService: boolean
    hasSlot: boolean
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`${API}/marketplace/organizations/${org.id}/booking-readiness`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setReadiness(d)
      })
      .catch(() => {
        if (!cancelled) setReadiness(null)
      })
    return () => {
      cancelled = true
    }
  }, [org.id])

  useEffect(() => {
    let cancelled = false
    fetch(`${API}/marketplace/organizations/${org.id}/specialists`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return
        const list: Specialist[] = Array.isArray(d) ? d : (d?.specialists ?? [])
        setSpecialists(list)
        if (list.length > 0) setSelectedSpec(list[0])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [org.id])

  useEffect(() => {
    if (!selectedSpec) return
    let cancelled = false
    setServices([])
    setSelectedService(null)
    fetch(`${API}/marketplace/organizations/${org.id}/specialists/${selectedSpec.id}/services`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return
        setServices(Array.isArray(d) ? d : (d?.services ?? []))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [selectedSpec, org.id])

  useEffect(() => {
    if (!selectedSpec || !selectedDate) return
    let cancelled = false
    setSlotsLoading(true)
    const sq = selectedService ? `&serviceId=${selectedService.id}` : ''
    fetch(
      `${API}/marketplace/organizations/${org.id}/specialists/${selectedSpec.id}/slots?date=${selectedDate}&days=1${sq}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return
        setSlots(d?.slots ?? [])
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
  }, [selectedSpec, selectedDate, selectedService, org.id])

  const calDays = useMemo(() => {
    const first = new Date(year, month, 1)
    const dow = (first.getDay() + 6) % 7
    const total = new Date(year, month + 1, 0).getDate()
    const cells: Array<number | null> = Array(dow).fill(null)
    for (let d = 1; d <= total; d++) cells.push(d)
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [month, year])

  const ds = (d: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const isPast = (d: number) => {
    const a = new Date(year, month, d)
    const b = new Date()
    a.setHours(0, 0, 0, 0)
    b.setHours(0, 0, 0, 0)
    return a < b
  }
  const prevMo = () =>
    month === 0 ? (setMonth(11), setYear((y) => y - 1)) : setMonth((m) => m - 1)
  const nextMo = () =>
    month === 11 ? (setMonth(0), setYear((y) => y + 1)) : setMonth((m) => m + 1)
  const fmtDate = (s: string) =>
    new Date(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })

  const slotsForDay = slots.filter((s) => s.date === selectedDate)
  const canProceed = !!selectedDate && !!selectedSlot

  const handleBook = async () => {
    if (!selectedSlot) return
    setBooking(true)
    setBookError(null)
    try {
      const token = await getIdToken()
      if (!token) {
        setBookError('Войдите в аккаунт, чтобы записаться')
        return
      }
      const res = await fetch(`${API}/marketplace/organizations/${org.id}/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          specialistId: selectedSpec?.id,
          serviceId: selectedService?.id ?? null,
          slotId: selectedSlot.id,
          date: selectedSlot.date,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(
          res.status === 409 ? 'Это время уже занято' : d?.error || 'Не удалось оформить запись'
        )
      }
      const done = await res.json().catch(() => ({}))
      setPayment(done?.payment ?? null)
      setBookedSlot(selectedSlot)
      setStep('done')
    } catch (e: any) {
      setBookError(e?.message ?? 'Произошла ошибка')
    } finally {
      setBooking(false)
    }
  }

  return {
    org,
    locale,
    onClose,
    today,
    todayStr,
    step,
    setStep,
    specialists,
    setSpecialists,
    selectedSpec,
    setSelectedSpec,
    services,
    setServices,
    selectedService,
    setSelectedService,
    month,
    setMonth,
    year,
    setYear,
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
    bookedSlot,
    setBookedSlot,
    bookError,
    setBookError,
    readiness,
    setReadiness,
    calDays,
    ds,
    isPast,
    prevMo,
    nextMo,
    fmtDate,
    slotsForDay,
    canProceed,
    handleBook,
  }
}

export type BookingPanelCtx = ReturnType<typeof useBookingPanel>
