export interface Group {
  id: string
  name: string
  description: string | null
  color: string
  orgId: string
  /** children in the group */
  childCount: number
  /** families the group's news reaches (parents who connected) */
  parentCount: number
  lastAssignedAt: string | null
  lastAssignedTaskTitles: string[] | null
  createdAt: string | null
  ownerId?: string
  ownerName?: string
}

export interface Assignment {
  id: string
  groupId: string
  groupName: string
  title: string
  description: string | null
  dueDate: string | null
  taskTitles: string[]
  contentRoadmapIds: string[]
  roadmapNames: string[]
  childCount: number
  tasksCreated: number
  assignedBy: string
  assignedAt: string | null
  status: 'active' | 'closed'
}

interface SubmissionTask {
  taskId: string
  title: string
  submissionText: string | null
  fileUrl: string | null
  submittedAt: string | null
}

export interface Submission {
  childId: string
  childName: string
  age?: number
  /** One assignment can bundle several task docs per child (one per content
   * task/roadmap step) — each with its own answer/attachment. */
  tasks: SubmissionTask[]
  status: 'pending' | 'submitted' | 'graded'
  submittedAt: string | null
  grade: 'approved' | 'needs_revision' | null
  feedback: string | null
  feedbackAt: string | null
}

export interface AssignmentDetail extends Assignment {
  ownerId: string
  contentTaskIds?: string[]
  submissions: Submission[]
  roadmaps?: { id: string; name: string; taskTitles: string[]; taskIds?: string[] }[]
}

export type { GroupChild, GroupCandidate } from '@/lib/b2b/api'

export interface ContentTaskItem {
  id: string
  title: string
  description?: string
}

export interface ContentRoadmapItem {
  id: string
  name: string
  description?: string
  taskIds: string[]
}

export type TimeT = (key: string, values?: Record<string, string | number>) => string
