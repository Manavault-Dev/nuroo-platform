// Types
export interface ImportChildRowData {
  firstName: string
  lastName?: string
  dateOfBirth?: string
  gender?: string
  groupLabel?: string
  expectedParentName?: string
  contactPhone?: string
  contactEmail?: string
}

export interface ImportChildRow {
  row: number
  data: ImportChildRowData
  valid: boolean
  error?: string
}

export interface ParentJoinLinkView {
  link: { code: string; url: string; enabled: boolean; requireApproval: boolean } | null
  pendingCount: number
}

export type JoinRequestReason =
  | 'approval_required'
  | 'ambiguous_match'
  | 'already_connected'
  | 'limit_reached'

export interface JoinRequestItem {
  id: string
  parentName: string
  parentEmail: string
  childName: string
  dateOfBirth: string
  reason: JoinRequestReason | string
  suggestedChild: { id: string; name: string } | null
  createdAt: string | null
}

export interface ChildGroupRef {
  /** `ownerId:groupId`: unique across the centre */
  id: string
  name: string
  color: string | null
}

export interface ChildSummary {
  id: string
  name: string
  parentId?: string | null
  age?: number
  speechStepId?: string
  speechStepNumber?: number
  lastActiveDate?: string
  completedTasksCount: number
  /** the groups the child is in (none: the list the centre has not sorted yet) */
  groups?: ChildGroupRef[]
  /** `YYYY-MM-DD`: the admission date from the profile, else the day the child was added */
  enrolledAt?: string | null
}

export interface ParentInfo {
  uid: string
  displayName?: string
  email?: string
  linkedAt?: string
}

export interface ChildDetail extends ChildSummary {
  organizationId: string
  parentInfo?: ParentInfo
  recentTasks: Array<{
    id: string
    title: string
    status: 'completed' | 'pending' | 'in-progress'
    completedAt?: string
  }>
  /** why and when the child left, when it is in the archive */
  archive?: ArchiveState | null
}

/** Why a child left the centre. */
export type ArchiveReason = 'graduated' | 'stopped' | 'transferred' | 'other'
/** What the archive shows: a reason given, or what is known of an older removal. */
export type ShownArchiveReason = ArchiveReason | 'unknown' | 'parent_left'

export interface ArchiveState {
  reason: ShownArchiveReason
  /** the last day the child came */
  leftOn: string | null
  note: string | null
  archivedAt: string | null
  archivedBy: string | null
}

export interface ArchivedChild extends ArchiveState {
  childId: string
  name: string
  branchId: string | null
  archivedByName: string | null
  /** what is still owed to the centre */
  debt: number
  /** the parent the child had, with the contacts the centre kept */
  parent: { uid: string; name: string | null; phone: string | null; whatsapp: string | null } | null
}

export interface ArchiveChildInput {
  reason: ArchiveReason
  leftOn: string
  note?: string | null
}

export interface SpecialistNote {
  id: string
  childId: string
  orgId: string
  specialistId: string
  specialistName: string
  text: string
  tags?: string[]
  visibleToParent?: boolean
  createdAt: string
  updatedAt: string
}

export interface ChildTask {
  id: string
  title: string
  description: string | null
  status: 'pending' | 'completed'
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
  completedAt: string | null
  submissionText: string | null
  fileUrl: string | null
  submittedAt: string | null
  submissionStatus?: 'pending' | 'submitted' | 'graded'
  grade?: 'approved' | 'needs_revision' | null
  feedback?: string | null
  feedbackAt?: string | null
  groupAssignmentId?: string | null
}

export type ChildTaskResponse = ChildTask & {
  createdAt: string
  updatedAt: string
}

export interface ActivityDay {
  date: string
  tasksAttempted: number
  tasksCompleted: number
  feedback?: { mood: 'good' | 'ok' | 'hard'; comment?: string; timestamp: string }
}

export type TimelineResponse = { days: ActivityDay[] }

// ── Guardians ─────────────────────────────────────────────────────────────────

export interface Guardian {
  id: string
  fullName: string
  relationship: 'mother' | 'father' | 'guardian' | 'other'
  phone?: string
  whatsapp?: string
  email?: string
  address?: string
  preferredContactMethod?: 'phone' | 'whatsapp' | 'email'
  isPrimaryContact?: boolean
  isEmergencyContact?: boolean
  appUserId?: string
  createdAt?: string
  updatedAt?: string
}

export interface GuardianInput {
  fullName: string
  relationship: 'mother' | 'father' | 'guardian' | 'other'
  phone?: string
  whatsapp?: string
  email?: string
  preferredContactMethod?: 'phone' | 'whatsapp' | 'email'
  isPrimaryContact?: boolean
  isEmergencyContact?: boolean
}

// ── Child Intake Form ─────────────────────────────────────────────────────────

export interface ChildIntakeForm {
  // 1. General info
  childFullName?: string
  dateOfBirth?: string
  ageText?: string
  homeAddress?: string
  contactPhone?: string
  filledBy?: 'mother' | 'father' | 'guardian' | 'other'
  filledByOther?: string
  // 2. Complaints
  mainConcerns?: string
  firstNoticedAt?: string
  previousSpecialists?: string[]
  previousSpecialistsOther?: string
  // 3. Pregnancy
  motherAgeAtPregnancy?: number
  pregnancyNumber?: string
  pregnancyComplications?: boolean
  pregnancyFactors?: string[]
  pregnancyFactorsOther?: string
  pregnancyHospitalizations?: string
  gestationWeeks?: number
  // 4. Birth
  birthTypes?: string[]
  birthComplications?: boolean
  birthFactors?: string[]
  birthFactorsOther?: string
  weightAtBirth?: string
  heightAtBirth?: string
  apgarScore?: string
  criedImmediately?: boolean
  neededResuscitation?: boolean
  inIncubator?: boolean
  daysInHospital?: number
  // 5a. Motor
  heldHeadAt?: string
  rolledOverAt?: string
  satAt?: string
  crawledAt?: string
  stoodAt?: string
  walkedAt?: string
  toneIssues?: boolean
  neurologistBefore3?: boolean
  // 5b. Speech
  cooingAt?: string
  babblingAt?: string
  firstWordsAt?: string
  phraseSpeechAt?: string
  speechRegression?: boolean
  understandsSpeech?: 'well' | 'partially' | 'poorly'
  usesGestures?: boolean
  hasEcholalia?: boolean
  speechFeatures?: string[]
  // 5c. Social
  eyeContact?: 'yes' | 'rarely' | 'no'
  respondsToName?: 'yes' | 'sometimes' | 'no'
  likedCommunication?: boolean
  playedRoleGames?: boolean
  behaviorFeatures?: string[]
  behaviorFeaturesOther?: string
  // 6. Health
  healthConditions?: string[]
  healthConditionsOther?: string
  hospitalizations?: string
  longTermMedications?: string
  // 7. Nutrition & sleep
  breastfed?: boolean
  breastfedUntil?: string
  feedingDifficulties?: boolean
  selectiveEating?: boolean
  sleepDisorders?: boolean
  sleepDisordersDescription?: string
  // 8. Family history
  familyConditions?: string[]
  familyConditionsOther?: string
  familyConditionsWho?: string
  // 9. Institutions
  attendedInstitutions?: string[]
  adaptationDescription?: string
  groupDifficulties?: string
  // 10. Self-care
  selfCareSkills?: string[]
  // 11. Additional
  additionalInfo?: string
  // Who wrote it down, when someone other than the parent filled it in
  infoSource?: 'parent_words' | 'documents' | 'specialist_observation'
  sourceNote?: string
  // Metadata
  filledAt?: string | null
  updatedAt?: string | null
  filledByParentUid?: string
  completedByStaffUid?: string
  lastEditedBy?: string
  lastEditedByRole?: 'parent' | 'specialist' | 'org_admin'
  lastEditedAt?: string | null
  /** only for the save: marks the questionnaire as completed */
  submitted?: boolean
}

/** One entry in the history of changes to a child's questionnaire. */
export interface IntakeHistoryEntry {
  id: string
  at: string | null
  byUid: string | null
  byName: string
  byRole: 'specialist' | 'org_admin' | null
  /** answer by answer: what it was and what it became */
  changes: Record<string, { from: unknown; to: unknown }>
  infoSource: 'parent_words' | 'documents' | 'specialist_observation' | null
  sourceNote: string | null
  completed: boolean
}

/** A child in a group, with its parent once one has connected. */
export interface GroupChild {
  childId: string
  name: string
  age: number | null
  parentUserId: string | null
  parentName: string | null
  parentEmail: string | null
  addedAt: string | null
}

/** A child of the centre that can be put in a group. */
export interface GroupCandidate {
  childId: string
  name: string
  age: number | null
  parentName: string | null
  inGroup: boolean
}
