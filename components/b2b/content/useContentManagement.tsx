'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { apiClient } from '@/lib/b2b/api'
import { useAlert } from '@/components/ui/AlertDialog'
import { BookOpen, CheckSquare } from 'lucide-react'
import {
  ContentType,
  ITEMS_PAGE_SIZE,
  ContentManagementProps,
  ContentItem,
  OrgGroup,
} from './contentManagementHelpers'

export function useContentManagement({
  mode,
  orgId,
  pageTitle,
  pageSubtitle,
}: ContentManagementProps) {
  const t = useTranslations('b2b.pages.assignments')
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<ContentType>('tasks')
  const [visibleItemCount, setVisibleItemCount] = useState(ITEMS_PAGE_SIZE)
  const [taskSearchQuery, setTaskSearchQuery] = useState('')
  const [taskCategoryFilter, setTaskCategoryFilter] = useState('')
  const [taskDifficultyFilter, setTaskDifficultyFilter] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ContentItem | null>(null)
  const [saving, setSaving] = useState(false)

  const [tasks, setTasks] = useState<ContentItem[]>([])
  const [roadmaps, setRoadmaps] = useState<ContentItem[]>([])

  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [mediaFile, setMediaFile] = useState<File | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [taskSelectValue, setTaskSelectValue] = useState('')

  // Preview modal state
  const [previewTask, setPreviewTask] = useState<ContentItem | null>(null)

  // Split-panel state (org mode tasks tab)
  const [selectedTask, setSelectedTask] = useState<ContentItem | null>(null)
  const [orgGroups, setOrgGroups] = useState<OrgGroup[]>([])
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(new Set())
  const [assignDueDate, setAssignDueDate] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [assignSuccess, setAssignSuccess] = useState(false)
  const [loadingGroups, setLoadingGroups] = useState(false)
  const { alert, confirm } = useAlert()

  const loadContent = async () => {
    try {
      if (mode === 'global') {
        const [tasksData, roadmapsData] = await Promise.all([
          apiClient.getTasks(),
          apiClient.getRoadmaps(),
        ])
        setTasks(tasksData.tasks || [])
        setRoadmaps(roadmapsData.roadmaps || [])
      } else if (mode === 'org' && orgId) {
        const [tasksRes, roadmapsRes] = await Promise.all([
          apiClient.getOrgContentTasks(orgId),
          apiClient.getOrgContentRoadmaps(orgId),
        ])
        setTasks(tasksRes.tasks || [])
        setRoadmaps(roadmapsRes.roadmaps || [])
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : t('loadError')
      alert(errorMessage, { type: 'error' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (mode === 'global' || (mode === 'org' && orgId)) {
      setLoading(true)
      loadContent()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, orgId])

  useEffect(() => {
    setVisibleItemCount(ITEMS_PAGE_SIZE)
  }, [activeTab, taskSearchQuery, taskCategoryFilter, taskDifficultyFilter])

  // Load org groups once for the assignment panel
  useEffect(() => {
    if (mode !== 'org' || !orgId) return
    setLoadingGroups(true)
    apiClient
      .getGroups(orgId)
      .then((res) => setOrgGroups(res.groups || []))
      .catch(() => setOrgGroups([]))
      .finally(() => setLoadingGroups(false))
  }, [mode, orgId])

  const handleCreate = () => {
    setEditingItem(null)
    setFormData({ taskIds: [] })
    setMediaFile(null)
    setUploadProgress(0)
    setTaskSelectValue('')
    setIsModalOpen(true)
  }

  const handleEdit = (item: ContentItem) => {
    setEditingItem(item)
    const editData: Record<string, unknown> = { ...item }
    if (!editData.taskIds && item.steps) {
      editData.taskIds = item.steps.filter((s) => s.taskId).map((s) => s.taskId!)
    }
    if (!editData.taskIds) editData.taskIds = []
    // Ensure AI-generated fields are preserved when editing
    if (!editData.instructions) editData.instructions = []
    if (!editData.parentTip) editData.parentTip = ''
    if (!editData.expectedResult) editData.expectedResult = ''
    setIsModalOpen(true)
    setFormData(editData)
    setMediaFile(null)
    setUploadProgress(0)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setEditingItem(null)
    setFormData({})
    setMediaFile(null)
    setUploadProgress(0)
    setTaskSelectValue('')
  }

  const requireMediaForNewTask =
    mode === 'global' &&
    activeTab === 'tasks' &&
    !mediaFile &&
    !editingItem &&
    !formData.videoUrl &&
    !formData.imageUrl

  const handleSave = async () => {
    if (activeTab === 'roadmaps' && !formData.name) {
      alert(t('nameRequired'), { type: 'warning' })
      return
    }
    if (activeTab !== 'roadmaps' && !formData.title) {
      alert(t('titleRequired'), { type: 'warning' })
      return
    }
    if (requireMediaForNewTask) {
      alert(t('mediaRequired'), { type: 'warning' })
      return
    }

    setSaving(true)
    try {
      if (mode === 'org' && orgId) {
        if (editingItem) {
          if (activeTab === 'tasks') {
            await apiClient.updateOrgContentTask(orgId, editingItem.id, {
              title: (formData.title as string) || '',
              description: (formData.description as string) || undefined,
              category: formData.category as string | undefined,
              difficulty: formData.difficulty as 'easy' | 'medium' | 'hard' | undefined,
              estimatedDuration: formData.estimatedDuration as number | undefined,
              ageRange: formData.ageRange as { min: number; max: number } | undefined,
              instructions: formData.instructions as string[] | undefined,
              parentTip: (formData.parentTip as string) || undefined,
              expectedResult: (formData.expectedResult as string) || undefined,
              videoUrl: (formData.videoUrl as string) || undefined,
              imageUrl: (formData.imageUrl as string) || undefined,
            })
          } else {
            await apiClient.updateOrgContentRoadmap(orgId, editingItem.id, {
              name: (formData.name as string) || '',
              description: (formData.description as string) || undefined,
              taskIds: (formData.taskIds as string[]) || [],
            })
          }
        } else {
          if (activeTab === 'tasks') {
            if (mediaFile) {
              setUploadProgress(10)
              await apiClient.uploadOrgTaskMedia(orgId, mediaFile, {
                title: (formData.title as string) || '',
                description: formData.description as string | undefined,
                category: formData.category as string | undefined,
                difficulty: formData.difficulty as 'easy' | 'medium' | 'hard' | undefined,
                estimatedDuration: formData.estimatedDuration as number | undefined,
                ageRange: formData.ageRange as { min: number; max: number } | undefined,
                instructions: formData.instructions as string[] | undefined,
              })
              setUploadProgress(100)
            } else {
              await apiClient.createOrgContentTask(orgId, {
                title: (formData.title as string) || '',
                description: (formData.description as string) || undefined,
                category: formData.category as string | undefined,
                difficulty: formData.difficulty as 'easy' | 'medium' | 'hard' | undefined,
                estimatedDuration: formData.estimatedDuration as number | undefined,
                ageRange: formData.ageRange as { min: number; max: number } | undefined,
                instructions: formData.instructions as string[] | undefined,
                parentTip: (formData.parentTip as string) || undefined,
                expectedResult: (formData.expectedResult as string) || undefined,
                videoUrl: (formData.videoUrl as string) || undefined,
                imageUrl: (formData.imageUrl as string) || undefined,
              })
            }
          } else {
            await apiClient.createOrgContentRoadmap(orgId, {
              name: (formData.name as string) || '',
              description: (formData.description as string) || undefined,
              taskIds: (formData.taskIds as string[]) || [],
            })
          }
        }
      } else {
        if (editingItem) {
          switch (activeTab) {
            case 'tasks':
              if (mediaFile) {
                setUploadProgress(10)
                await apiClient.uploadTaskMedia(
                  mediaFile,
                  (formData.title as string) || editingItem.title || '',
                  {
                    description: formData.description as string | undefined,
                    category: formData.category as string | undefined,
                    difficulty: formData.difficulty as 'easy' | 'medium' | 'hard' | undefined,
                    estimatedDuration: formData.estimatedDuration as number | undefined,
                    ageRange: formData.ageRange as { min: number; max: number } | undefined,
                    instructions: formData.instructions as string[] | undefined,
                    taskId: editingItem.id,
                  }
                )
                setUploadProgress(100)
              } else if (mode === 'org' && orgId) {
                await apiClient.updateOrgContentTask(
                  orgId,
                  editingItem.id,
                  formData as Record<string, unknown>
                )
              } else {
                await apiClient.updateTask(editingItem.id, formData as Record<string, unknown>)
              }
              break
            case 'roadmaps':
              if (mode === 'org' && orgId) {
                await apiClient.updateOrgContentRoadmap(
                  orgId,
                  editingItem.id,
                  formData as Record<string, unknown>
                )
              } else {
                await apiClient.updateRoadmap(editingItem.id, formData as Record<string, unknown>)
              }
              break
          }
        } else {
          switch (activeTab) {
            case 'tasks':
              if (mediaFile && mode === 'org' && orgId) {
                setUploadProgress(10)
                await apiClient.uploadOrgTaskMedia(orgId, mediaFile, {
                  title: (formData.title as string) || '',
                  description: formData.description as string | undefined,
                  category: formData.category as string | undefined,
                  difficulty: formData.difficulty as 'easy' | 'medium' | 'hard' | undefined,
                  estimatedDuration: formData.estimatedDuration as number | undefined,
                  ageRange: formData.ageRange as { min: number; max: number } | undefined,
                  instructions: formData.instructions as string[] | undefined,
                })
                setUploadProgress(100)
              } else if (mediaFile && mode === 'global') {
                setUploadProgress(10)
                await apiClient.uploadTaskMedia(mediaFile, (formData.title as string) || '', {
                  description: formData.description as string | undefined,
                  category: formData.category as string | undefined,
                  difficulty: formData.difficulty as 'easy' | 'medium' | 'hard' | undefined,
                  estimatedDuration: formData.estimatedDuration as number | undefined,
                  ageRange: formData.ageRange as { min: number; max: number } | undefined,
                  instructions: formData.instructions as string[] | undefined,
                })
                setUploadProgress(100)
              } else if (mode === 'org' && orgId) {
                await apiClient.createOrgContentTask(orgId, formData as Record<string, unknown>)
              } else {
                await apiClient.createTask(formData as Record<string, unknown>)
              }
              break
            case 'roadmaps':
              if (mode === 'org' && orgId) {
                await apiClient.createOrgContentRoadmap(orgId, formData as Record<string, unknown>)
              } else {
                await apiClient.createRoadmap(formData as Record<string, unknown>)
              }
              break
          }
        }
      }

      const wasEditing = !!editingItem
      handleCloseModal()
      await loadContent()
      setTimeout(
        () => alert(wasEditing ? t('updatedSuccess') : t('createdSuccess'), { type: 'success' }),
        300
      )
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : t('saveError')
      alert(errorMessage, { type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (type: ContentType, id: string) => {
    const confirmed = await confirm(
      t(type === 'tasks' ? 'deleteTaskConfirm' : 'deleteRoadmapConfirm')
    )
    if (!confirmed) return
    try {
      if (mode === 'org' && orgId) {
        if (type === 'tasks') await apiClient.deleteOrgContentTask(orgId, id)
        else await apiClient.deleteOrgContentRoadmap(orgId, id)
      } else {
        if (type === 'tasks') await apiClient.deleteTask(id)
        else await apiClient.deleteRoadmap(id)
      }
      setTasks((prev) => (type === 'tasks' ? prev.filter((t) => t.id !== id) : prev))
      setRoadmaps((prev) => (type === 'roadmaps' ? prev.filter((r) => r.id !== id) : prev))
      if (selectedTask?.id === id) setSelectedTask(null)
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : t('deleteError')
      alert(errorMessage, { type: 'error' })
    }
  }

  const handleAssign = async () => {
    if (!orgId || !selectedTask || selectedGroupIds.size === 0) return
    setAssigning(true)
    setAssignSuccess(false)
    try {
      await Promise.all(
        Array.from(selectedGroupIds).map((groupId) =>
          apiClient.assignGroupTasks(orgId, groupId, [selectedTask.id], assignDueDate || null)
        )
      )
      setAssignSuccess(true)
      setSelectedGroupIds(new Set())
      setAssignDueDate('')
      setTimeout(() => setAssignSuccess(false), 2500)
    } catch (error: unknown) {
      alert(error instanceof Error ? error.message : t('assignError'), { type: 'error' })
    } finally {
      setAssigning(false)
    }
  }

  const toggleGroup = (id: string) => {
    setSelectedGroupIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const updateFormField = (field: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const tabs = [
    { id: 'tasks' as ContentType, label: t('tasks'), icon: CheckSquare, count: tasks.length },
    { id: 'roadmaps' as ContentType, label: t('roadmaps'), icon: BookOpen, count: roadmaps.length },
  ]

  const taskCategories = Array.from(
    new Set(tasks.map((task) => task.category?.trim()).filter(Boolean) as string[])
  ).sort((a, b) => a.localeCompare(b))
  const taskCategoryFilterOptions = [
    { value: '', label: t('allCategories') },
    ...taskCategories.map((category) => ({ value: category, label: category })),
  ]
  const taskDifficultyFilterOptions = [
    { value: '', label: t('allDifficulties') },
    { value: 'easy', label: t('difficultyEasy') },
    { value: 'medium', label: t('difficultyMedium') },
    { value: 'hard', label: t('difficultyHard') },
  ]
  const filteredTasks = tasks.filter((task) => {
    const query = taskSearchQuery.trim().toLowerCase()
    const matchesSearch =
      !query ||
      [task.title, task.description, task.category]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query))
    const matchesCategory = !taskCategoryFilter || task.category === taskCategoryFilter
    const matchesDifficulty = !taskDifficultyFilter || task.difficulty === taskDifficultyFilter
    return matchesSearch && matchesCategory && matchesDifficulty
  })
  const hasTaskFilters = Boolean(taskSearchQuery || taskCategoryFilter || taskDifficultyFilter)
  const currentItems = activeTab === 'tasks' ? filteredTasks : roadmaps
  const visibleItems = currentItems.slice(0, visibleItemCount)
  const hasMoreItems = visibleItems.length < currentItems.length
  const isTasksTab = activeTab === 'tasks'
  const title = pageTitle ?? (mode === 'org' ? t('title') : t('contentManagement'))
  const subtitle = pageSubtitle ?? (mode === 'org' ? t('subtitle') : t('contentManagementSubtitle'))

  // ── Split-panel layout for org mode tasks ────────────────────────────────
  const showSplitPanel = mode === 'org' && isTasksTab

  return {
    mode,
    orgId,
    pageTitle,
    pageSubtitle,
    t,
    loading,
    setLoading,
    activeTab,
    setActiveTab,
    visibleItemCount,
    setVisibleItemCount,
    taskSearchQuery,
    setTaskSearchQuery,
    taskCategoryFilter,
    setTaskCategoryFilter,
    taskDifficultyFilter,
    setTaskDifficultyFilter,
    isModalOpen,
    setIsModalOpen,
    editingItem,
    setEditingItem,
    saving,
    setSaving,
    tasks,
    setTasks,
    roadmaps,
    setRoadmaps,
    formData,
    setFormData,
    mediaFile,
    setMediaFile,
    uploadProgress,
    setUploadProgress,
    taskSelectValue,
    setTaskSelectValue,
    previewTask,
    setPreviewTask,
    selectedTask,
    setSelectedTask,
    orgGroups,
    setOrgGroups,
    selectedGroupIds,
    setSelectedGroupIds,
    assignDueDate,
    setAssignDueDate,
    assigning,
    setAssigning,
    assignSuccess,
    setAssignSuccess,
    loadingGroups,
    setLoadingGroups,
    alert,
    confirm,
    loadContent,
    handleCreate,
    handleEdit,
    handleCloseModal,
    requireMediaForNewTask,
    handleSave,
    handleDelete,
    handleAssign,
    toggleGroup,
    updateFormField,
    tabs,
    taskCategories,
    taskCategoryFilterOptions,
    taskDifficultyFilterOptions,
    filteredTasks,
    hasTaskFilters,
    currentItems,
    visibleItems,
    hasMoreItems,
    isTasksTab,
    title,
    subtitle,
    showSplitPanel,
  }
}

export type ContentCtx = ReturnType<typeof useContentManagement>
