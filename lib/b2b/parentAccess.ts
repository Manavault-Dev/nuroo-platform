/** What the child profile says about a parent who is not connected yet. */
export type ParentAccessState = 'none' | 'invited' | 'review'

/** A used invitation with no parent connected is history: the parent was disconnected. */
export function parentAccessState(invite: { status: string } | null): ParentAccessState {
  if (invite?.status === 'pending') return 'invited'
  if (invite?.status === 'pending_review') return 'review'
  return 'none'
}

/** The API sends a Firestore timestamp as `{ _seconds }`. */
export function inviteDate(value: unknown): Date | null {
  const seconds = (value as { _seconds?: unknown } | null | undefined)?._seconds
  return typeof seconds === 'number' ? new Date(seconds * 1000) : null
}
