'use client'

import { useRef, useState } from 'react'
import type { CourseModule, Lesson } from '@/lib/b2b/types/course'
import { Plus, Trash2, Pencil, ChevronDown, ChevronUp, FileText, GripVertical } from 'lucide-react'
import {
  LESSON_ICONS,
  LESSON_LABELS,
  LessonType,
  moveItem,
} from '@/components/b2b/video-courses/courseEditorModel'

export function LessonRow({
  lesson,
  moduleId,
  orgId,
  courseId,
  isAdmin,
  isDragging,
  onDelete,
  onEdit,
  onDragHandleStart,
  onDragEnd,
}: {
  lesson: Lesson
  moduleId: string
  orgId: string
  courseId: string
  isAdmin: boolean
  isDragging?: boolean
  onDelete: (modId: string, l: Lesson) => void
  onEdit: (modId: string, l: Lesson) => void
  onDragHandleStart: () => void
  onDragEnd?: () => void
}) {
  const Icon = LESSON_ICONS[lesson.type as LessonType] ?? FileText
  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 bg-gray-50 rounded-2xl group ${isDragging ? 'opacity-40' : ''}`}
    >
      <div
        draggable={isAdmin}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', lesson.id)
          onDragHandleStart()
        }}
        onDragEnd={onDragEnd}
        className={`shrink-0 ${isAdmin ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        <GripVertical className="w-4 h-4 text-gray-300" />
      </div>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-gray-500 shadow-sm">
        <Icon className="w-4 h-4" />
      </span>
      <span className="flex-1 text-sm text-gray-800 truncate">{lesson.title}</span>
      <span className="text-xs text-gray-500 bg-white border border-gray-100 px-2.5 py-1 rounded-full">
        {LESSON_LABELS[lesson.type as LessonType] ?? lesson.type}
      </span>
      {lesson.videoDurationMin && (
        <span className="text-xs text-gray-400">{lesson.videoDurationMin} мин</span>
      )}
      {isAdmin && (
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => onEdit(moduleId, lesson)}
            className="p-1.5 hover:bg-gray-200 rounded-xl text-gray-500"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDelete(moduleId, lesson)}
            className="p-1.5 hover:bg-red-100 rounded-xl text-red-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}

export function ModuleBlock({
  mod,
  orgId,
  courseId,
  isAdmin,
  isDragging,
  onDeleteModule,
  onAddLesson,
  onDeleteLesson,
  onEditLesson,
  onEditModule,
  onReorderLessons,
  onDragHandleStart,
  onDragEnd,
}: {
  mod: CourseModule & { lessons: Lesson[] }
  orgId: string
  courseId: string
  isAdmin: boolean
  isDragging?: boolean
  onDeleteModule: (m: CourseModule) => void
  onAddLesson: (modId: string) => void
  onDeleteLesson: (modId: string, l: Lesson) => void
  onEditLesson: (modId: string, l: Lesson) => void
  onEditModule: (m: CourseModule) => void
  onReorderLessons: (modId: string, lessons: Lesson[]) => void
  onDragHandleStart: () => void
  onDragEnd?: () => void
}) {
  const [expanded, setExpanded] = useState(true)
  const dragLessonFrom = useRef<number | null>(null)
  const [dragLessonOverIndex, setDragLessonOverIndex] = useState<number | null>(null)

  const handleLessonDrop = (toIndex: number) => {
    const fromIndex = dragLessonFrom.current
    dragLessonFrom.current = null
    setDragLessonOverIndex(null)
    if (fromIndex === null || fromIndex === toIndex) return
    onReorderLessons(mod.id, moveItem(mod.lessons, fromIndex, toIndex))
  }

  return (
    <div
      className={`bg-white border border-gray-100 rounded-3xl shadow-sm overflow-hidden ${isDragging ? 'opacity-40' : ''}`}
    >
      <div className="flex items-center gap-3 px-5 py-4 bg-gray-50/70 border-b border-gray-100">
        <div
          draggable={isAdmin}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', mod.id)
            onDragHandleStart()
          }}
          onDragEnd={onDragEnd}
          className={`shrink-0 ${isAdmin ? 'cursor-grab active:cursor-grabbing' : ''}`}
        >
          <GripVertical className="w-4 h-4 text-gray-300" />
        </div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex-1 flex items-center gap-2 text-left"
        >
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-gray-400" />
          ) : (
            <ChevronUp className="w-4 h-4 text-gray-400" />
          )}
          <span className="font-bold text-gray-900">{mod.title}</span>
          <span className="text-xs text-gray-400 ml-auto">{mod.lessons.length} уроков</span>
        </button>
        {isAdmin && (
          <div className="flex gap-1">
            <button
              onClick={() => onEditModule(mod)}
              className="p-2 hover:bg-gray-200 rounded-xl text-gray-500"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDeleteModule(mod)}
              className="p-2 hover:bg-red-100 rounded-xl text-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
      {expanded && (
        <div className="p-4 sm:p-5 space-y-2">
          {mod.lessons.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-4">
              Нет уроков. Добавьте первый урок.
            </p>
          )}
          {mod.lessons.map((l, idx) => (
            <div
              key={l.id}
              onDragOver={(e) => {
                if (dragLessonFrom.current === null) return
                e.preventDefault()
                if (dragLessonOverIndex !== idx) setDragLessonOverIndex(idx)
              }}
              onDrop={(e) => {
                e.preventDefault()
                handleLessonDrop(idx)
              }}
              className={dragLessonOverIndex === idx ? 'rounded-2xl ring-2 ring-primary-300' : ''}
            >
              <LessonRow
                lesson={l}
                moduleId={mod.id}
                orgId={orgId}
                courseId={courseId}
                isAdmin={isAdmin}
                isDragging={dragLessonFrom.current === idx}
                onDelete={onDeleteLesson}
                onEdit={onEditLesson}
                onDragHandleStart={() => {
                  dragLessonFrom.current = idx
                }}
                onDragEnd={() => {
                  dragLessonFrom.current = null
                  setDragLessonOverIndex(null)
                }}
              />
            </div>
          ))}
          {isAdmin && (
            <button
              onClick={() => onAddLesson(mod.id)}
              className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 border border-dashed border-gray-300 rounded-2xl text-sm font-medium text-gray-500 hover:border-primary-400 hover:text-primary-600 transition-colors mt-2"
            >
              <Plus className="w-4 h-4" /> Добавить урок
            </button>
          )}
        </div>
      )}
    </div>
  )
}
