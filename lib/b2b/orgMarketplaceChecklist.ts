/**
 * What an organization still has to fill in so parents can find it on the marketplace.
 *
 * Same six checks the server uses for `GET /orgs/:orgId/booking-setup`, but computed from the
 * form's live values, so the list ticks off while the admin types, before anything is saved.
 * Pure, so it is unit-tested.
 */

export type OrgChecklistId = 'categories' | 'city' | 'address' | 'contact' | 'description' | 'logo'

export interface OrgChecklistInput {
  description: string
  city: string
  address: string
  contactPhone: string
  whatsappNumber: string
  logoUrl: string
  categories: string[]
}

export interface OrgChecklistItem {
  id: OrgChecklistId
  done: boolean
}

export interface OrgChecklist {
  items: OrgChecklistItem[]
  doneCount: number
  total: number
  /** first thing still to do, or null when everything is filled in */
  next: OrgChecklistId | null
  percent: number
}

const filled = (v: string): boolean => v.trim().length > 0

export function orgMarketplaceChecklist(input: OrgChecklistInput): OrgChecklist {
  // quick wins first: a tap on a category or a city costs less than writing a description
  const items: OrgChecklistItem[] = [
    { id: 'categories', done: input.categories.length > 0 },
    { id: 'city', done: filled(input.city) },
    { id: 'address', done: filled(input.address) },
    { id: 'contact', done: filled(input.contactPhone) || filled(input.whatsappNumber) },
    { id: 'logo', done: filled(input.logoUrl) },
    { id: 'description', done: filled(input.description) },
  ]
  const doneCount = items.filter((i) => i.done).length
  return {
    items,
    doneCount,
    total: items.length,
    next: items.find((i) => !i.done)?.id ?? null,
    percent: Math.round((doneCount / items.length) * 100),
  }
}

/** DOM id of the field that fixes an item; the form sections carry these ids. */
export const orgFieldDomId = (id: OrgChecklistId): string => `org-field-${id}`
