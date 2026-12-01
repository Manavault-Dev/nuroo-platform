'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { apiClient } from '@/lib/b2b/api'
import { BlockedPeriod, TeamMember, WeekSchedule } from '@/components/b2b/bookings/bookingTypes'
import {
  DAY_KEYS,
  dayKeyFromIso,
  emptyWeek,
  findBlockForSlot,
  generateDaySlots,
} from '@/components/b2b/bookings/bookingFormat'

export function useScheduleTab({
  orgId,
  isAdmin,
  specialistId,
}: {
  orgId: string
  isAdmin: boolean
  specialistId?: string
}) {
  const t = useTranslations('b2b.pages.bookings')

  // ── Schedule state ───────────────────────────────────────────────────────────
  const [team, setTeam] = useState<TeamMember[]>([])
  const [selectedUid, setSelectedUid] = useState(isAdmin ? '' : (specialistId ?? ''))
  const [schedule, setSchedule] = useState<WeekSchedule>(emptyWeek())
  const [slotDuration, setSlotDuration] = useState(60)
  const [breakMins, setBreakMins] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // ── Blocking state ───────────────────────────────────────────────────────────
  const now = new Date()
  const [blocks, setBlocks] = useState<BlockedPeriod[]>([])
  const [blocksLoading, setBlocksLoading] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)
  const [blockError, setBlockError] = useState('')
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const today = now.toISOString().split('T')[0]

  const days = DAY_KEYS.map((key) => ({ key, label: t(`days.${key}`) }))

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false)
      return
    }
    apiClient
      .getTeam(orgId)
      .then((t) => {
        setTeam(t)
        if (t.length > 0) setSelectedUid(t[0].uid)
      })
      .finally(() => setLoading(false))
  }, [orgId, isAdmin])

  useEffect(() => {
    if (!selectedUid) return
    setLoading(true)
    apiClient
      .getSpecialistAvailability(orgId, selectedUid)
      .then((res) => {
        if (res.availability) {
          const existing = res.availability
          const built = emptyWeek()
          for (const [day, wins] of Object.entries(existing.schedule || {})) {
            built[day] = {
              enabled: true,
              windows:
                (wins as any[]).length > 0 ? (wins as any[]) : [{ start: '09:00', end: '18:00' }],
            }
          }
          setSchedule(built)
          setSlotDuration(existing.slotDurationMinutes ?? 60)
          setBreakMins(existing.breakBetweenSlotsMinutes ?? 0)
        } else {
          setSchedule(emptyWeek())
        }
      })
      .catch(() => setSchedule(emptyWeek()))
      .finally(() => setLoading(false))
  }, [orgId, selectedUid])

  useEffect(() => {
    if (!selectedUid) return
    setBlocksLoading(true)
    apiClient
      .getSpecialistBlocking(orgId, selectedUid)
      .then((r) => setBlocks(r.blocks))
      .catch(() => setBlocks([]))
      .finally(() => setBlocksLoading(false))
  }, [orgId, selectedUid])

  const toggleDay = (day: string) => {
    setSchedule((s) => ({ ...s, [day]: { ...s[day], enabled: !s[day].enabled } }))
  }

  const updateWindow = (day: string, idx: number, field: 'start' | 'end', val: string) => {
    setSchedule((s) => {
      const wins = [...s[day].windows]
      wins[idx] = { ...wins[idx], [field]: val }
      return { ...s, [day]: { ...s[day], windows: wins } }
    })
  }

  // ── Save schedule ────────────────────────────────────────────────────────────

  const handleSave = async () => {
    setSaving(true)
    setSaved(false)
    try {
      const enabledSchedule: Record<string, { start: string; end: string }[]> = {}
      for (const [day, cfg] of Object.entries(schedule)) {
        if (cfg.enabled) enabledSchedule[day] = cfg.windows
      }
      await apiClient.updateSpecialistAvailability(orgId, selectedUid, {
        schedule: enabledSchedule,
        slotDurationMinutes: slotDuration,
        breakBetweenSlotsMinutes: breakMins,
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } finally {
      setSaving(false)
    }
  }

  // ── Blocking helpers (inline) ─────────────────────────────────────────────

  const isoDate = (y: number, m: number, d: number) =>
    `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

  const prevMonth = () =>
    viewMonth === 0 ? (setViewYear((y) => y - 1), setViewMonth(11)) : setViewMonth((m) => m - 1)
  const nextMonth = () =>
    viewMonth === 11 ? (setViewYear((y) => y + 1), setViewMonth(0)) : setViewMonth((m) => m + 1)

  const monthLabel = new Intl.DateTimeFormat('ru', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(viewYear, viewMonth, 1))

  const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate()
  const calOffset = (() => {
    const d = new Date(viewYear, viewMonth, 1).getDay()
    return d === 0 ? 6 : d - 1
  })()

  const hasAnyBlock = (date: string) => blocks.some((b) => date >= b.startDate && date <= b.endDate)

  const windowsForDate = (date: string) => {
    const key = dayKeyFromIso(date)
    const cfg = schedule[key]
    return cfg?.enabled ? cfg.windows : null
  }

  const slotsForDate = (date: string) => {
    const w = windowsForDate(date)
    return w ? generateDaySlots(w, slotDuration, breakMins) : null
  }

  const toggleSlot = async (date: string, start: string, end: string) => {
    const slotKey = `${date}|${start}`
    const existing = findBlockForSlot(date, start, end, blocks)
    setToggling(slotKey)
    setBlockError('')
    try {
      if (existing) {
        await apiClient.deleteSpecialistBlock(orgId, selectedUid, existing.id)
        setBlocks((prev) => prev.filter((b) => b.id !== existing.id))
      } else {
        const res = await apiClient.createSpecialistBlock(orgId, selectedUid, {
          startDate: date,
          endDate: date,
          startTime: start,
          endTime: end,
          reason: null,
        })
        setBlocks((prev) => [
          ...prev,
          {
            id: res.block.id,
            startDate: date,
            endDate: date,
            startTime: start,
            endTime: end,
            reason: null,
          },
        ])
      }
    } catch {
      setBlockError(existing ? t('blockDeleteError') : t('blockSaveError'))
    } finally {
      setToggling(null)
    }
  }

  // ── Derived values for calendar panel ────────────────────────────────────────

  const selectedSlots = selectedDate ? slotsForDate(selectedDate) : null
  const selectedDayLabel = selectedDate
    ? new Intl.DateTimeFormat('ru', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(selectedDate + 'T00:00:00Z'))
    : null
  const blockedCountOnDay = selectedDate
    ? blocks.filter((b) => selectedDate >= b.startDate && selectedDate <= b.endDate).length
    : 0

  const CAL_DAYS = [
    t('days.mon'),
    t('days.tue'),
    t('days.wed'),
    t('days.thu'),
    t('days.fri'),
    t('days.sat'),
    t('days.sun'),
  ]

  return {
    orgId,
    isAdmin,
    specialistId,
    t,
    team,
    setTeam,
    selectedUid,
    setSelectedUid,
    schedule,
    setSchedule,
    slotDuration,
    setSlotDuration,
    breakMins,
    setBreakMins,
    loading,
    setLoading,
    saving,
    setSaving,
    saved,
    setSaved,
    now,
    blocks,
    setBlocks,
    blocksLoading,
    setBlocksLoading,
    toggling,
    setToggling,
    blockError,
    setBlockError,
    viewYear,
    setViewYear,
    viewMonth,
    setViewMonth,
    selectedDate,
    setSelectedDate,
    today,
    days,
    toggleDay,
    updateWindow,
    handleSave,
    isoDate,
    prevMonth,
    nextMonth,
    monthLabel,
    totalDays,
    calOffset,
    hasAnyBlock,
    windowsForDate,
    slotsForDate,
    toggleSlot,
    selectedSlots,
    selectedDayLabel,
    blockedCountOnDay,
    CAL_DAYS,
  }
}

export type ScheduleCtx = ReturnType<typeof useScheduleTab>
