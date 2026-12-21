import type { Firestore } from 'firebase-admin/firestore'

import { CLIENTS_COLLECTION } from './activity.js'
import { PLATFORMS, type Platform } from './clientInfo.js'
import type { ClientSeen, OrgProfile, PeopleExtras } from './people.js'

const COUNTRY_RE = /^[A-Z]{2}$/
const isPlatform = (v: unknown): v is Platform => PLATFORMS.includes(v as Platform)
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

/**
 * What `loadMetricsInputs` does not read: where each account opened Nuroo from, and what each
 * organization wrote about itself. Narrow field selections, like the rest of the loader.
 */
export async function loadPeopleExtras(db: Firestore): Promise<PeopleExtras> {
  const [clientSnap, orgSnap] = await Promise.all([
    db.collection(CLIENTS_COLLECTION).select('country', 'countries', 'platform', 'platforms').get(),
    db.collection('organizations').select('country', 'city', 'billing', 'createdBy').get(),
  ])

  const clients = new Map<string, ClientSeen>()
  for (const d of clientSnap.docs) {
    const c = d.data()
    clients.set(d.id, {
      country: typeof c.country === 'string' && COUNTRY_RE.test(c.country) ? c.country : null,
      platform: isPlatform(c.platform) ? c.platform : null,
      countries: strings(c.countries).filter((x) => COUNTRY_RE.test(x)),
      platforms: strings(c.platforms).filter(isPlatform),
    })
  }

  const orgProfiles = new Map<string, OrgProfile>()
  for (const d of orgSnap.docs) {
    const o = d.data()
    const billing = (o.billing ?? {}) as { planId?: unknown; status?: unknown }
    orgProfiles.set(d.id, {
      country: text(o.country),
      city: text(o.city),
      planId: text(billing.planId),
      billingStatus: text(billing.status),
      createdByUid: text(o.createdBy),
    })
  }
  return { clients, orgProfiles }
}
