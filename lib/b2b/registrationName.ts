import { apiClient } from './api'
import { getCurrentUser } from './authClient'

/**
 * Puts the name typed at registration (or the Google one) on the specialist profile.
 * Call it after the organization is created or joined: a profile made any earlier would
 * cost the welcome email. A name somebody already has is never replaced.
 */
export async function saveRegistrationName(): Promise<void> {
  const user = getCurrentUser()
  const typed = user?.displayName?.trim()
  if (!typed) return

  try {
    const { name } = await apiClient.getMe()
    // Creating an organization fills the name with the start of the email.
    if (name && name !== user?.email?.split('@')[0]) return
    await apiClient.createProfile(typed)
  } catch {
    // It can be changed in settings, so this must not stop anyone from getting in.
  }
}
