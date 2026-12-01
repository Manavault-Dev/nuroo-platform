'use client'

import dynamic from 'next/dynamic'

export const OrgTaskForm = dynamic(() =>
  import('../OrgTaskForm').then((m) => ({ default: m.OrgTaskForm }))
)

export const AIInstructionHelper = dynamic(() =>
  import('../AIInstructionHelper').then((m) => ({ default: m.AIInstructionHelper }))
)

export type ContentManagementMode = 'global' | 'org'

export type ContentType = 'tasks' | 'roadmaps'

export const ITEMS_PAGE_SIZE = 24

export interface ContentManagementProps {
  mode: ContentManagementMode
  orgId?: string
  pageTitle?: string
  pageSubtitle?: string
}

export interface ContentItem {
  id: string
  title?: string
  name?: string
  description?: string
  category?: string
  ageRange?: { min: number; max: number }
  difficulty?: 'easy' | 'medium' | 'hard'
  estimatedDuration?: number
  materials?: string[]
  instructions?: string[]
  parentTip?: string
  expectedResult?: string
  videoUrl?: string
  imageUrl?: string
  thumbnailUrl?: string
  duration?: number
  type?: 'article' | 'video' | 'pdf' | 'image' | 'other'
  content?: string
  url?: string
  tags?: string[]
  steps?: Array<{ order: number; taskId?: string; title: string; description?: string }>
  taskIds?: string[]
  createdAt?: string
  updatedAt?: string
}

export interface OrgGroup {
  id: string
  name: string
  color: string
}
