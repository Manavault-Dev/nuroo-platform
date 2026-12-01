'use client'

export interface FormData {
  title: string
  description: string
  branchId: string
  category: string
  format: 'online' | 'offline'
  targetAudience: 'children' | 'parents' | 'specialists' | 'all'
  startDate: string
  endDate: string
  price: string
  currency: string
  maxParticipants: string
  ageMin: string
  ageMax: string
  scheduleType: 'manual' | 'recurring'
  // Recurring template
  weekdays: number[]
  recStartTime: string
  recEndTime: string
  repeatUntil: string
}

export const WEEKDAYS = [
  { n: 1, short: 'Пн' },
  { n: 2, short: 'Вт' },
  { n: 3, short: 'Ср' },
  { n: 4, short: 'Чт' },
  { n: 5, short: 'Пт' },
  { n: 6, short: 'Сб' },
  { n: 0, short: 'Вс' },
]
