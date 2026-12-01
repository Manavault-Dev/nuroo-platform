'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useRouter, Link } from '@/i18n/navigation'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient } from '@/lib/b2b/api'
import type { CourseModule, Lesson } from '@/lib/b2b/types/course'
import { PageSpinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import {
  EmptyState,
  IconBadge,
  SoftPill,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui/soft'
import { ArrowLeft, Plus, Pencil, Loader2, Eye, EyeOff, Settings, BookOpen } from 'lucide-react'
import {
  FullCourse,
  buildLessonPayload,
  moveItem,
} from '@/components/b2b/video-courses/courseEditorModel'
import { ModuleBlock } from '@/components/b2b/video-courses/ModuleBlock'
import { LessonModal } from '@/components/b2b/video-courses/LessonModal'
import { CourseSettingsModal } from '@/components/b2b/video-courses/CourseSettingsModal'
import { ModuleModal } from '@/components/b2b/video-courses/ModuleModal'

// ---------- main ----------

export default function CourseEditorPage() {
  const params = useParams()
  const courseId = params.courseId as string
  const router = useRouter()
  const { profile, orgId, isAdmin, isLoading } = usePageAuth()
  const { alert, confirm } = useAlert()

  const [course, setCourse] = useState<FullCourse | null>(null)
  const [loading, setLoading] = useState(true)
  const [publishing, setPublishing] = useState(false)

  const [lessonModal, setLessonModal] = useState<{
    moduleId: string
    lesson: Partial<Lesson> | null
  } | null>(null)
  const [moduleModal, setModuleModal] = useState<{ mod: Partial<CourseModule> | null } | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const dragModuleFrom = useRef<number | null>(null)
  const [dragModuleOverIndex, setDragModuleOverIndex] = useState<number | null>(null)

  const load = useCallback(
    async (oid: string) => {
      setLoading(true)
      try {
        const res = await apiClient.getCourseFull(oid, courseId)
        setCourse(res as unknown as FullCourse)
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Не удалось загрузить курс', { type: 'error' })
      } finally {
        setLoading(false)
      }
    },
    [courseId]
  )

  useEffect(() => {
    if (isLoading) return
    if (!profile) {
      router.push('/b2b/login')
      return
    }
    if (orgId) load(orgId)
  }, [isLoading, profile, orgId, load, router])

  const handleTogglePublish = async () => {
    if (!orgId || !course) return
    const isPublished = course.status === 'PUBLISHED'
    setPublishing(true)
    try {
      await apiClient.publishOrgCourse(orgId, courseId, !isPublished)
      setCourse((prev) => (prev ? { ...prev, status: isPublished ? 'DRAFT' : 'PUBLISHED' } : prev))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Ошибка', { type: 'error' })
    } finally {
      setPublishing(false)
    }
  }

  const handleSaveCourseSettings = async (data: Record<string, unknown>) => {
    if (!orgId) return
    await apiClient.updateOrgCourse(orgId, courseId, data)
    setCourse((prev) => (prev ? ({ ...prev, ...data } as FullCourse) : prev))
    setSettingsOpen(false)
  }

  // --- Module CRUD ---
  const handleSaveModule = async (data: Partial<CourseModule>) => {
    if (!orgId) return
    if (data.id) {
      await apiClient.updateCourseModule(orgId, courseId, data.id, {
        title: data.title,
        description: data.description,
      })
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              modules: prev.modules.map((m) => (m.id === data.id ? { ...m, ...data } : m)),
            }
          : prev
      )
    } else {
      const order = course ? course.modules.length + 1 : 1
      const modulePayload = {
        title: data.title!,
        description: data.description ?? undefined,
        order,
      }
      const res = await apiClient.createCourseModule(orgId, courseId, modulePayload)
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              modules: [
                ...prev.modules,
                {
                  id: res.id,
                  title: modulePayload.title,
                  description: modulePayload.description ?? null,
                  order,
                  lessonCount: 0,
                  lessons: [],
                },
              ],
            }
          : prev
      )
    }
    setModuleModal(null)
  }

  const handleDeleteModule = async (mod: CourseModule) => {
    if (!orgId) return
    const ok = await confirm(`Удалить модуль «${mod.title}» и все его уроки?`)
    if (!ok) return
    try {
      await apiClient.deleteCourseModule(orgId, courseId, mod.id)
      setCourse((prev) =>
        prev ? { ...prev, modules: prev.modules.filter((m) => m.id !== mod.id) } : prev
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось удалить модуль', { type: 'error' })
    }
  }

  const handleReorderModules = async (modules: (CourseModule & { lessons: Lesson[] })[]) => {
    if (!orgId) return
    setCourse((prev) => (prev ? { ...prev, modules } : prev))
    try {
      await apiClient.reorderCourseModules(
        orgId,
        courseId,
        modules.map((m) => m.id)
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось сохранить порядок модулей', {
        type: 'error',
      })
      load(orgId)
    }
  }

  const handleReorderLessons = async (moduleId: string, lessons: Lesson[]) => {
    if (!orgId) return
    setCourse((prev) =>
      prev
        ? { ...prev, modules: prev.modules.map((m) => (m.id === moduleId ? { ...m, lessons } : m)) }
        : prev
    )
    try {
      await apiClient.reorderCourseLessons(
        orgId,
        courseId,
        moduleId,
        lessons.map((l) => l.id)
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось сохранить порядок уроков', {
        type: 'error',
      })
      load(orgId)
    }
  }

  const handleModuleDrop = (toIndex: number) => {
    const fromIndex = dragModuleFrom.current
    dragModuleFrom.current = null
    setDragModuleOverIndex(null)
    if (fromIndex === null || fromIndex === toIndex || !course) return
    handleReorderModules(moveItem(course.modules, fromIndex, toIndex))
  }

  // --- Lesson CRUD ---
  const handleSaveLesson = async (moduleId: string, data: Partial<Lesson>) => {
    if (!orgId) return
    const targetModule = course?.modules.find((m) => m.id === moduleId)
    const fallbackOrder = targetModule?.lessons.length ?? 0
    const payload = buildLessonPayload(data, fallbackOrder)

    if (data.id) {
      await apiClient.updateCourseLesson(orgId, courseId, moduleId, data.id, payload)
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              modules: prev.modules.map((m) =>
                m.id === moduleId
                  ? {
                      ...m,
                      lessons: m.lessons.map((l) =>
                        l.id === data.id ? ({ ...l, ...payload } as Lesson) : l
                      ),
                    }
                  : m
              ),
            }
          : prev
      )
    } else {
      const res = await apiClient.createCourseLesson(orgId, courseId, moduleId, payload)
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              modules: prev.modules.map((m) =>
                m.id === moduleId
                  ? {
                      ...m,
                      lessons: [...m.lessons, { id: res.id, ...payload } as Lesson],
                    }
                  : m
              ),
            }
          : prev
      )
    }
    setLessonModal(null)
  }

  const handleDeleteLesson = async (moduleId: string, lesson: Lesson) => {
    if (!orgId) return
    const ok = await confirm(`Удалить урок «${lesson.title}»?`)
    if (!ok) return
    try {
      await apiClient.deleteCourseLesson(orgId, courseId, moduleId, lesson.id)
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              modules: prev.modules.map((m) =>
                m.id === moduleId
                  ? {
                      ...m,
                      lessons: m.lessons.filter((l) => l.id !== lesson.id),
                    }
                  : m
              ),
            }
          : prev
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось удалить урок', { type: 'error' })
    }
  }

  if (isLoading || loading) return <PageSpinner />
  if (!course) return null

  const isPublished = course.status === 'PUBLISHED'
  const totalLessons = course.modules.reduce((s, m) => s + m.lessons.length, 0)

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <Link
            href={`/b2b/video-courses${orgId ? `?orgId=${orgId}` : ''}`}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 -ml-3 text-sm font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-800 mb-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Назад к курсам
          </Link>
          <h2 className="text-2xl font-bold text-gray-900">{course.title}</h2>
          <div className="flex items-center gap-3 mt-1.5 flex-wrap">
            <SoftPill tone={isPublished ? 'emerald' : 'amber'}>
              {isPublished ? 'Опубликован' : 'Черновик'}
            </SoftPill>
            <span className="text-sm text-gray-500">
              {course.modules.length} модулей · {totalLessons} уроков
            </span>
          </div>
        </div>
        {isAdmin && (
          <div className="flex gap-2 flex-wrap shrink-0">
            <button onClick={() => setSettingsOpen(true)} className={secondaryButtonClass}>
              <Pencil className="w-4 h-4" /> Редактировать
            </button>
            <button
              onClick={handleTogglePublish}
              disabled={publishing}
              className={`inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold transition-all ${
                isPublished
                  ? 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                  : 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700'
              } disabled:opacity-60`}
            >
              {publishing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPublished ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
              {isPublished ? 'Снять с публикации' : 'Опубликовать'}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Modules + lessons */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-gray-900 flex items-center gap-2.5">
              <IconBadge icon={BookOpen} tone="sky" size="sm" /> Программа курса
            </h3>
            {isAdmin && (
              <button
                onClick={() => setModuleModal({ mod: null })}
                className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 border border-gray-200 bg-white rounded-2xl text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Модуль
              </button>
            )}
          </div>

          {course.modules.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              tone="sky"
              title="Нет модулей"
              hint="Добавьте первый модуль, а в него уроки."
              action={
                isAdmin ? (
                  <button
                    onClick={() => setModuleModal({ mod: null })}
                    className={primaryButtonClass}
                  >
                    <Plus className="w-4 h-4" /> Добавить модуль
                  </button>
                ) : undefined
              }
            />
          ) : (
            course.modules.map((mod, idx) => (
              <div
                key={mod.id}
                onDragOver={(e) => {
                  if (dragModuleFrom.current === null) return
                  e.preventDefault()
                  if (dragModuleOverIndex !== idx) setDragModuleOverIndex(idx)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  handleModuleDrop(idx)
                }}
                className={dragModuleOverIndex === idx ? 'rounded-3xl ring-2 ring-primary-300' : ''}
              >
                <ModuleBlock
                  mod={mod}
                  orgId={orgId ?? ''}
                  courseId={courseId}
                  isAdmin={isAdmin}
                  isDragging={dragModuleFrom.current === idx}
                  onDeleteModule={handleDeleteModule}
                  onAddLesson={(modId) => setLessonModal({ moduleId: modId, lesson: null })}
                  onDeleteLesson={handleDeleteLesson}
                  onEditLesson={(modId, l) => setLessonModal({ moduleId: modId, lesson: l })}
                  onEditModule={(m) => setModuleModal({ mod: m })}
                  onReorderLessons={handleReorderLessons}
                  onDragHandleStart={() => {
                    dragModuleFrom.current = idx
                  }}
                  onDragEnd={() => {
                    dragModuleFrom.current = null
                    setDragModuleOverIndex(null)
                  }}
                />
              </div>
            ))
          )}
        </div>

        {/* Sidebar info */}
        <div className="space-y-4">
          <div className="bg-white border border-gray-100 rounded-3xl shadow-sm p-5">
            <h4 className="font-bold text-gray-900 mb-4 flex items-center gap-2.5">
              <IconBadge icon={Settings} tone="violet" size="sm" /> Параметры курса
            </h4>
            <dl className="space-y-3 text-sm">
              {[
                { label: 'Категория', value: course.category || '—' },
                { label: 'Уровень', value: course.difficulty || '—' },
                { label: 'Возраст', value: course.ageRange || '—' },
                { label: 'Для кого', value: course.targetAudience || '—' },
                {
                  label: 'Доступ',
                  value:
                    course.accessPolicy === 'PAID'
                      ? `Платно · ${course.price} ${course.currency}`
                      : 'Бесплатно',
                },
                {
                  label: 'Видимость',
                  value: course.visibility === 'PUBLIC' ? 'Маркетплейс' : 'Только организация',
                },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between gap-2">
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="text-gray-900 font-medium text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="bg-white border border-gray-100 rounded-3xl shadow-sm p-5">
            <h4 className="font-bold text-gray-900 mb-2">Описание</h4>
            <p className="text-sm text-gray-600 leading-relaxed">{course.description || '—'}</p>
            {course.tags && course.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {course.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 bg-gray-100 text-gray-600 text-xs font-medium rounded-full"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      {settingsOpen && (
        <CourseSettingsModal
          course={course}
          onSave={handleSaveCourseSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {moduleModal && (
        <ModuleModal
          mod={moduleModal.mod}
          onSave={handleSaveModule}
          onClose={() => setModuleModal(null)}
        />
      )}
      {lessonModal && orgId && (
        <LessonModal
          moduleId={lessonModal.moduleId}
          orgId={orgId}
          lesson={lessonModal.lesson}
          onSave={handleSaveLesson}
          onClose={() => setLessonModal(null)}
        />
      )}
    </div>
  )
}
