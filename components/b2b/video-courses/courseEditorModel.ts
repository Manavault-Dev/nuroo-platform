import type { CourseModule, Lesson } from '@/lib/b2b/types/course'
import { Video, FileText, CheckSquare, File } from 'lucide-react'

export type LessonType = 'video' | 'text' | 'task' | 'pdf'

export interface FullCourse {
  id: string
  title: string
  description: string
  status: string
  visibility: string
  accessPolicy: string
  price: number
  currency: string
  category?: string
  difficulty?: string
  ageRange?: string
  targetAudience?: string
  tags?: string[]
  modules: (CourseModule & { lessons: Lesson[] })[]
}

export const LESSON_ICONS: Record<LessonType, React.ElementType> = {
  video: Video,
  text: FileText,
  task: CheckSquare,
  pdf: File,
}

export const LESSON_LABELS: Record<LessonType, string> = {
  video: 'Видео',
  text: 'Текст',
  task: 'Задание',
  pdf: 'PDF',
}

export const CATEGORIES = [
  'Логопедия',
  'АВА-терапия',
  'Психология',
  'Моторика',
  'Арт-терапия',
  'Нейрокоррекция',
  'Подготовка к школе',
  'Сенсорная интеграция',
  'Другое',
]

export const DIFFICULTY = [
  { value: 'BEGINNER', label: 'Начальный' },
  { value: 'INTERMEDIATE', label: 'Средний' },
  { value: 'ADVANCED', label: 'Продвинутый' },
]

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function buildLessonPayload(
  data: Partial<Lesson>,
  fallbackOrder: number
): Record<string, unknown> {
  const type = (data.type ?? 'video') as LessonType
  const payload: Record<string, unknown> = {
    title: data.title?.trim() ?? '',
    type,
    order: typeof data.order === 'number' ? data.order : fallbackOrder,
  }

  if (type === 'video') {
    const videoUrl = data.videoUrl?.trim()
    if (videoUrl) payload.videoUrl = videoUrl

    const duration =
      typeof data.videoDurationMin === 'number'
        ? data.videoDurationMin
        : Number(data.videoDurationMin)
    if (Number.isFinite(duration) && duration >= 0) {
      payload.videoDurationMin = duration
    }
  }

  if (type === 'text') {
    payload.body = data.body?.trim() || null
  }

  if (type === 'task') {
    payload.taskDescription = data.taskDescription?.trim() || null
    payload.taskExample = data.taskExample?.trim() || null
  }

  if (type === 'pdf') {
    const pdfUrl = data.pdfUrl?.trim()
    if (pdfUrl) payload.pdfUrl = pdfUrl
    payload.pdfName = data.pdfName?.trim() || null
  }

  return payload
}
