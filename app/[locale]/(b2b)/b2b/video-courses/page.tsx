'use client'

import { useCallback, useEffect, useState } from 'react'
import { Link } from '@/i18n/navigation'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient } from '@/lib/b2b/api'
import type { Course } from '@/lib/b2b/types/course'
import { isPublishedCourse, isPublicCourse, STATUS_COLORS } from '@/lib/b2b/types/course'
import { BookOpen, Plus, Video, Users, Globe, Lock, Eye, EyeOff, Trash2 } from 'lucide-react'
import { PageSpinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { EmptyState, StatCard, primaryButtonClass } from '@/components/ui/soft'
import { useRouter } from '@/i18n/navigation'
import { useRef } from 'react'

function CourseCard({
  course,
  orgId,
  isAdmin,
  onDelete,
  onTogglePublish,
}: {
  course: Course
  orgId: string
  isAdmin: boolean
  onDelete: (c: Course) => void
  onTogglePublish: (c: Course) => void
}) {
  const isPublished = isPublishedCourse(course)
  const isPublic = isPublicCourse(course)
  const statusColor = STATUS_COLORS[course.status] ?? 'bg-gray-100 text-gray-600'

  return (
    <div className="bg-white border border-gray-100 rounded-3xl shadow-sm hover:-translate-y-0.5 hover:shadow-md hover:border-primary-200 transition-all group flex flex-col overflow-hidden">
      {/* Cover */}
      <Link href={`/b2b/video-courses/${course.id}?orgId=${orgId}`}>
        <div className="relative h-44 overflow-hidden bg-gradient-to-br from-primary-50 via-sky-50 to-violet-100">
          {course.coverUrl || course.coverImageUrl ? (
            <img
              src={course.coverUrl ?? course.coverImageUrl ?? ''}
              alt={course.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="flex items-center justify-center h-full">
              <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/80 shadow-sm">
                <Video className="w-8 h-8 text-primary-400" />
              </span>
            </div>
          )}
          <span
            className={`absolute top-3 left-3 px-3 py-1 text-xs font-semibold rounded-full shadow-sm ${statusColor}`}
          >
            {isPublished ? 'Опубликован' : 'Черновик'}
          </span>
          <span
            className={`absolute top-3 right-3 px-3 py-1 text-xs font-semibold rounded-full shadow-sm flex items-center gap-1 ${isPublic ? 'bg-sky-100 text-sky-700' : 'bg-white/90 text-gray-600'}`}
          >
            {isPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            {isPublic ? 'Маркетплейс' : 'Только орг.'}
          </span>
        </div>
      </Link>

      {/* Info */}
      <div className="p-5 flex flex-col flex-1">
        <Link href={`/b2b/video-courses/${course.id}?orgId=${orgId}`} className="flex-1">
          <h3 className="font-bold text-gray-900 text-[17px] line-clamp-2 group-hover:text-primary-600 transition-colors">
            {course.title}
          </h3>
          <p className="text-sm text-gray-500 mt-1 line-clamp-2">{course.description}</p>
        </Link>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-medium text-gray-600">
          <span className="flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            {course.moduleCount} модулей
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1.5">
            <Video className="w-3.5 h-3.5" />
            {course.lessonCount} уроков
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-gray-50 px-3 py-1.5">
            <Users className="w-3.5 h-3.5" />
            {course.enrollmentCount}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="rounded-full bg-primary-50 px-3 py-1 text-sm font-bold text-primary-700">
            {course.price === 0
              ? 'Бесплатно'
              : `${course.price.toLocaleString()} ${course.currency}`}
          </span>
          {isAdmin && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onTogglePublish(course)}
                className={`h-9 w-9 justify-center rounded-xl text-xs font-medium flex items-center gap-1 transition-colors ${
                  isPublished
                    ? 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                    : 'text-green-700 bg-green-50 hover:bg-green-100'
                }`}
                title={isPublished ? 'Снять с публикации' : 'Опубликовать'}
              >
                {isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => onDelete(course)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-red-500 hover:bg-red-50 transition-colors"
                title="Удалить"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function VideoCoursesPage() {
  const router = useRouter()
  const routerRef = useRef(router)
  routerRef.current = router

  const { profile, orgId, isAdmin, isLoading } = usePageAuth()
  const { alert, confirm } = useAlert()

  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(false)

  const loadCourses = useCallback(async (oid: string) => {
    setLoading(true)
    try {
      const res = await apiClient.getOrgCourses(oid)
      setCourses(res.courses ?? [])
    } catch {
      setCourses([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isLoading) return
    if (!profile) {
      routerRef.current.push('/b2b/login')
      return
    }
    if (orgId) loadCourses(orgId)
  }, [isLoading, profile, orgId, loadCourses])

  const handleDelete = async (course: Course) => {
    if (!orgId) return
    const ok = await confirm(`Удалить курс «${course.title}»? Это действие необратимо.`)
    if (!ok) return
    try {
      await apiClient.deleteOrgCourse(orgId, course.id)
      setCourses((prev) => prev.filter((c) => c.id !== course.id))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось удалить курс', { type: 'error' })
    }
  }

  const handleTogglePublish = async (course: Course) => {
    if (!orgId) return
    const isPublished = isPublishedCourse(course)
    try {
      await apiClient.publishOrgCourse(orgId, course.id, !isPublished)
      setCourses((prev) =>
        prev.map((c) =>
          c.id === course.id ? { ...c, status: isPublished ? 'DRAFT' : 'PUBLISHED' } : c
        )
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось обновить статус', { type: 'error' })
    }
  }

  if (isLoading || loading) return <PageSpinner />

  const published = courses.filter(isPublishedCourse)
  const drafts = courses.filter((c) => !isPublishedCourse(c))

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Видеокурсы</h2>
          <p className="text-gray-500 mt-1 text-sm">
            Создавайте предзаписанные курсы как на Udemy — модули, уроки, видео
          </p>
        </div>
        {isAdmin && (
          <Link
            href={`/b2b/video-courses/new${orgId ? `?orgId=${orgId}` : ''}`}
            className={`${primaryButtonClass} whitespace-nowrap`}
          >
            <Plus className="w-4 h-4" />
            Новый курс
          </Link>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-8">
        <StatCard icon={BookOpen} tone="teal" label="Всего курсов" value={courses.length} />
        <StatCard icon={Eye} tone="emerald" label="Опубликовано" value={published.length} />
        <StatCard icon={EyeOff} tone="amber" label="Черновики" value={drafts.length} />
        <StatCard
          icon={Users}
          tone="sky"
          label="Всего учеников"
          value={courses.reduce((s, c) => s + c.enrollmentCount, 0)}
        />
      </div>

      {/* Courses grid */}
      {courses.length === 0 ? (
        <EmptyState
          icon={Video}
          tone="violet"
          title="Нет видеокурсов"
          hint="Создайте первый предзаписанный курс — модули, уроки и видео"
          action={
            isAdmin ? (
              <Link
                href={`/b2b/video-courses/new${orgId ? `?orgId=${orgId}` : ''}`}
                className={primaryButtonClass}
              >
                <Plus className="w-4 h-4" />
                Создать первый курс
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              orgId={orgId ?? ''}
              isAdmin={isAdmin}
              onDelete={handleDelete}
              onTogglePublish={handleTogglePublish}
            />
          ))}
        </div>
      )}
    </div>
  )
}
