import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'

/**
 * Security rules tests. They run against the Firestore emulator and describe,
 * in one place, who may do what from a client. Read them as the contract:
 * if a test here is changed, a real access rule has changed.
 */

let env: RulesTestEnvironment

const ALICE = 'alice'
const BOB = 'bob'

const asAlice = () => env.authenticatedContext(ALICE).firestore()
const asBob = () => env.authenticatedContext(BOB).firestore()
const asAnon = () => env.unauthenticatedContext().firestore()
const asClaimAdmin = () =>
  env.authenticatedContext('admin_claim', { platform_admin: true }).firestore()
const asRoleAdmin = () => env.authenticatedContext('admin_role').firestore()

/** Write fixtures with rules disabled (this is what the backend / Admin SDK does). */
async function seed(
  fn: (
    db: ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>
  ) => Promise<void>
) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await fn(ctx.firestore())
  })
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-nuroo-rules',
    firestore: {
      rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8085,
    },
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
})

describe('deny by default', () => {
  it('closes everything to anonymous visitors (the bug we are fixing)', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'users/alice'), { email: 'alice@test.dev' })
      await setDoc(doc(db, 'organizations/org1'), { name: 'Org' })
      await setDoc(doc(db, 'children/c1'), { name: 'Child' })
    })
    const anon = asAnon()

    await assertFails(getDoc(doc(anon, 'users/alice')))
    await assertFails(getDoc(doc(anon, 'organizations/org1')))
    await assertFails(getDoc(doc(anon, 'children/c1')))
    await assertFails(getDocs(collection(anon, 'users')))
    await assertFails(setDoc(doc(anon, 'users/mallory'), { email: 'x' }))
    await assertFails(setDoc(doc(anon, 'anything/at-all'), { x: 1 }))
  })

  it('closes server-only collections even to signed-in users', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'organizations/org1'), {
        name: 'Org',
        billing: { stripeCustomerId: 'cus_1' },
      })
      await setDoc(doc(db, 'organizations/org1/members/alice'), { role: 'org_admin' })
      await setDoc(doc(db, 'invites/CODE'), { orgId: 'org1' })
      await setDoc(doc(db, 'orgInvites/CODE'), { orgId: 'org1' })
      await setDoc(doc(db, 'userBookings/alice/items/b1'), { price: 1 })
    })
    const alice = asAlice()

    await assertFails(getDoc(doc(alice, 'organizations/org1')))
    await assertFails(getDocs(collection(alice, 'organizations')))
    await assertFails(getDoc(doc(alice, 'organizations/org1/members/alice')))
    await assertFails(setDoc(doc(alice, 'organizations/org1/members/alice'), { role: 'org_admin' }))
    await assertFails(getDoc(doc(alice, 'invites/CODE')))
    await assertFails(getDoc(doc(alice, 'orgInvites/CODE')))
    await assertFails(getDoc(doc(alice, 'userBookings/alice/items/b1')))
    await assertFails(setDoc(doc(alice, 'brand-new-collection/x'), { x: 1 }))
  })
})

describe('users/{uid}', () => {
  it('lets a person read and write their own document', async () => {
    const alice = asAlice()

    await assertSucceeds(
      setDoc(doc(alice, 'users/alice'), { email: 'alice@test.dev', childName: 'Sam' })
    )
    await assertSucceeds(getDoc(doc(alice, 'users/alice')))
    await assertSucceeds(updateDoc(doc(alice, 'users/alice'), { childName: 'Sam K', streak: 3 }))
    await assertSucceeds(deleteDoc(doc(alice, 'users/alice')))
  })

  it("does not let anyone read or write somebody else's document", async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'users/alice'), { email: 'alice@test.dev' })
    })

    await assertFails(getDoc(doc(asBob(), 'users/alice')))
    await assertFails(updateDoc(doc(asBob(), 'users/alice'), { email: 'bob@evil.dev' }))
    await assertFails(setDoc(doc(asBob(), 'users/alice'), { email: 'bob@evil.dev' }))
    await assertFails(deleteDoc(doc(asBob(), 'users/alice')))
  })

  it('cannot be listed', async () => {
    await assertFails(getDocs(collection(asAlice(), 'users')))
  })

  it('cannot grant itself platform-admin power', async () => {
    const alice = asAlice()

    await assertFails(setDoc(doc(alice, 'users/alice'), { platformRole: 'platform_admin' }))
    await assertFails(setDoc(doc(alice, 'users/alice'), { superAdmin: true }))

    await assertSucceeds(setDoc(doc(alice, 'users/alice'), { email: 'a@test.dev' }))
    await assertFails(updateDoc(doc(alice, 'users/alice'), { platformRole: 'platform_admin' }))
    await assertFails(updateDoc(doc(alice, 'users/alice'), { superAdmin: true }))
    await assertFails(
      setDoc(doc(alice, 'users/alice'), { platformRole: 'platform_admin' }, { merge: true })
    )
  })

  it('keeps an admin role that was set by the backend, and still lets the admin edit other fields', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'users/admin_role'), {
        platformRole: 'platform_admin',
        email: 'boss@test.dev',
      })
    })
    const admin = asRoleAdmin()

    await assertSucceeds(updateDoc(doc(admin, 'users/admin_role'), { email: 'boss2@test.dev' }))
    await assertFails(updateDoc(doc(admin, 'users/admin_role'), { platformRole: null }))
  })

  describe('sub-collections', () => {
    it('lets the owner use consents, saves and the Nuri chat', async () => {
      const alice = asAlice()

      await assertSucceeds(
        setDoc(doc(alice, 'users/alice/consents/PRIVACY_POLICY'), { acceptedAt: 'now' })
      )
      await assertSucceeds(setDoc(doc(alice, 'users/alice/saves/org_1'), { type: 'org' }))
      await assertSucceeds(deleteDoc(doc(alice, 'users/alice/saves/org_1')))
      await assertSucceeds(setDoc(doc(alice, 'users/alice/nuri_messages/m1'), { text: 'hi' }))
    })

    it('keeps accepted consents as a record: they can be added and refreshed, never deleted', async () => {
      const alice = asAlice()
      await assertSucceeds(
        setDoc(doc(alice, 'users/alice/consents/PRIVACY_POLICY'), { acceptedAt: 'now' })
      )

      await assertFails(deleteDoc(doc(alice, 'users/alice/consents/PRIVACY_POLICY')))
    })

    it("hides one person's sub-collections from everyone else", async () => {
      await seed(async (db) => {
        await setDoc(doc(db, 'users/alice/saves/org_1'), { type: 'org' })
        await setDoc(doc(db, 'users/alice/consents/PRIVACY_POLICY'), { acceptedAt: 'now' })
        await setDoc(doc(db, 'users/alice/notifications/n1'), { title: 'x', read: false })
      })
      const bob = asBob()

      await assertFails(getDoc(doc(bob, 'users/alice/saves/org_1')))
      await assertFails(getDoc(doc(bob, 'users/alice/consents/PRIVACY_POLICY')))
      await assertFails(getDoc(doc(bob, 'users/alice/notifications/n1')))
      await assertFails(setDoc(doc(bob, 'users/alice/saves/org_2'), { type: 'org' }))
    })

    it('does NOT let people grant themselves paid course access or calendar tokens', async () => {
      const alice = asAlice()

      await assertFails(
        setDoc(doc(alice, 'users/alice/courseEntitlements/course1'), { active: true })
      )
      await assertFails(
        setDoc(doc(alice, 'users/alice/integrations/google_calendar'), { refreshToken: 'x' })
      )
      await assertFails(getDoc(doc(alice, 'users/alice/integrations/google_calendar')))
    })

    it('lets the owner read and mark notifications, but not forge new ones', async () => {
      await seed(async (db) => {
        await setDoc(doc(db, 'users/alice/notifications/n1'), { title: 'Hello', read: false })
      })
      const alice = asAlice()

      await assertSucceeds(getDoc(doc(alice, 'users/alice/notifications/n1')))
      await assertSucceeds(updateDoc(doc(alice, 'users/alice/notifications/n1'), { read: true }))
      await assertFails(
        setDoc(doc(alice, 'users/alice/notifications/fake'), { title: 'You won', read: false })
      )
    })
  })
})

describe('parents/{uid}', () => {
  it('belongs to its owner only', async () => {
    await assertSucceeds(setDoc(doc(asAlice(), 'parents/alice'), { childName: 'Sam' }))
    await assertSucceeds(getDoc(doc(asAlice(), 'parents/alice')))
    await assertFails(getDoc(doc(asBob(), 'parents/alice')))
    await assertFails(setDoc(doc(asBob(), 'parents/alice'), { childName: 'x' }))
  })
})

describe.each(['tasks', 'dailyTasks', 'progress', 'messages'])(
  '%s (owned through userId)',
  (col) => {
    it('lets the owner create, read, update and delete', async () => {
      const alice = asAlice()

      await assertSucceeds(setDoc(doc(alice, `${col}/t1`), { userId: ALICE, title: 'Task' }))
      await assertSucceeds(getDoc(doc(alice, `${col}/t1`)))
      await assertSucceeds(updateDoc(doc(alice, `${col}/t1`), { title: 'Task 2' }))
      await assertSucceeds(deleteDoc(doc(alice, `${col}/t1`)))
    })

    it("blocks reading, changing and deleting somebody else's documents", async () => {
      await seed(async (db) => {
        await setDoc(doc(db, `${col}/t1`), { userId: ALICE, title: 'Private' })
      })
      const bob = asBob()

      await assertFails(getDoc(doc(bob, `${col}/t1`)))
      await assertFails(updateDoc(doc(bob, `${col}/t1`), { title: 'hacked' }))
      await assertFails(deleteDoc(doc(bob, `${col}/t1`)))
    })

    it("blocks creating a document in somebody else's name", async () => {
      await assertFails(setDoc(doc(asBob(), `${col}/t2`), { userId: ALICE, title: 'Planted' }))
    })

    it('blocks handing a document over to another user', async () => {
      await seed(async (db) => {
        await setDoc(doc(db, `${col}/t1`), { userId: ALICE, title: 'Mine' })
      })

      await assertFails(updateDoc(doc(asAlice(), `${col}/t1`), { userId: BOB }))
    })

    it('allows a query filtered to the own uid and refuses an unfiltered one', async () => {
      await seed(async (db) => {
        await setDoc(doc(db, `${col}/a1`), { userId: ALICE })
        await setDoc(doc(db, `${col}/b1`), { userId: BOB })
      })
      const alice = asAlice()

      await assertSucceeds(getDocs(query(collection(alice, col), where('userId', '==', ALICE))))
      await assertFails(getDocs(collection(alice, col)))
      await assertFails(getDocs(query(collection(alice, col), where('userId', '==', BOB))))
    })

    it('treats a missing document as "not found" for a signed-in user, but never for an anonymous one', async () => {
      await assertSucceeds(getDoc(doc(asAlice(), `${col}/does-not-exist`)))
      await assertFails(getDoc(doc(asAnon(), `${col}/does-not-exist`)))
    })
  }
)

describe('skillsProfiles/{userId_childId}', () => {
  it('is reachable only by the user whose id prefixes the document id', async () => {
    await assertSucceeds(setDoc(doc(asAlice(), 'skillsProfiles/alice_child1'), { skills: {} }))
    await assertSucceeds(getDoc(doc(asAlice(), 'skillsProfiles/alice_child1')))
    await assertFails(getDoc(doc(asBob(), 'skillsProfiles/alice_child1')))
    await assertFails(setDoc(doc(asBob(), 'skillsProfiles/alice_child1'), { skills: {} }))
    await assertFails(setDoc(doc(asBob(), 'skillsProfiles/alice2_child1'), { skills: {} }))
  })

  it('does not match a user whose id merely starts the same way', async () => {
    // "bob" must not be able to use "bobby_*" ids.
    await assertFails(setDoc(doc(asBob(), 'skillsProfiles/bobby_child1'), { skills: {} }))
  })
})

describe('orgParents/{org}/parents/{uid} (the backend trusts this record)', () => {
  const path = 'orgParents/org1/parents/alice'

  beforeEach(async () => {
    await seed(async (db) => {
      await setDoc(doc(db, path), {
        parentUserId: ALICE,
        fullName: 'Alice',
        linkedSpecialistUid: 'spec1',
        status: 'active',
      })
    })
  })

  it('lets the parent read their own record', async () => {
    await assertSucceeds(getDoc(doc(asAlice(), path)))
    await assertFails(getDoc(doc(asBob(), path)))
  })

  it('lets the parent edit contact details only', async () => {
    const alice = asAlice()

    await assertSucceeds(
      updateDoc(doc(alice, path), {
        fullName: 'Alice K',
        phone: '+996555',
        whatsapp: '+996555',
        address: 'Bishkek',
      })
    )
    await assertFails(updateDoc(doc(alice, path), { linkedSpecialistUid: 'someone-else' }))
    await assertFails(updateDoc(doc(alice, path), { status: 'admin' }))
    await assertFails(updateDoc(doc(alice, path), { parentUserId: BOB }))
  })

  it('does not let a user create their own record to get into an organization', async () => {
    await assertFails(
      setDoc(doc(asBob(), 'orgParents/org1/parents/bob'), { parentUserId: BOB, status: 'active' })
    )
    await assertFails(
      setDoc(doc(asBob(), 'orgParents/org1/parents/bob'), { fullName: 'Bob' }, { merge: true })
    )
  })

  it('lets the parent leave the organization but nobody remove other people', async () => {
    await assertFails(deleteDoc(doc(asBob(), path)))
    await assertSucceeds(deleteDoc(doc(asAlice(), path)))
  })

  it('lets the app clean up its own legacy membership copies', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'organizations/org1/parents/alice'), { x: 1 })
      await setDoc(doc(db, 'orgs/org1/parents/alice'), { x: 1 })
      await setDoc(doc(db, 'b2bOrganizations/org1/parents/alice'), { x: 1 })
    })
    const alice = asAlice()

    await assertSucceeds(deleteDoc(doc(alice, 'organizations/org1/parents/alice')))
    await assertSucceeds(deleteDoc(doc(alice, 'orgs/org1/parents/alice')))
    await assertSucceeds(deleteDoc(doc(alice, 'b2bOrganizations/org1/parents/alice')))
    await assertFails(getDoc(doc(alice, 'organizations/org1/parents/alice')))
  })
})

describe('children/{child}', () => {
  beforeEach(async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'children/child_org'), { organizationId: 'org1', name: 'Sam' })
      await setDoc(doc(db, 'organizations/org1/children/child_org'), { parentUserId: ALICE })
      await setDoc(doc(db, 'children/child_org/links/current'), { status: 'active', orgId: 'org1' })
      await setDoc(doc(db, 'children/child_org/organizations/org1'), { orgId: 'org1' })
      await setDoc(doc(db, 'children/child_org/specialistNotes/n1'), {
        text: 'private clinical note',
      })
      await setDoc(doc(db, 'children/child_org/tasks/t1'), { title: 'assigned task' })
    })
  })

  it('keeps the child record and every CRM sub-collection server-only', async () => {
    const alice = asAlice() // the child's own parent

    await assertFails(getDoc(doc(alice, 'children/child_org')))
    await assertFails(setDoc(doc(alice, 'children/child_org'), { name: 'Renamed' }))
    await assertFails(getDoc(doc(alice, 'children/child_org/specialistNotes/n1')))
    await assertFails(getDoc(doc(alice, 'children/child_org/tasks/t1')))
    await assertFails(getDocs(collection(alice, 'children')))
  })

  it("lets the child's parent manage the link marker", async () => {
    const alice = asAlice()

    await assertSucceeds(getDoc(doc(alice, 'children/child_org/links/current')))
    await assertSucceeds(
      setDoc(
        doc(alice, 'children/child_org/links/current'),
        { status: 'none', orgId: null },
        { merge: true }
      )
    )
    await assertSucceeds(deleteDoc(doc(alice, 'children/child_org/organizations/org1')))
  })

  it('does not let another user touch the link marker', async () => {
    const bob = asBob()

    await assertFails(getDoc(doc(bob, 'children/child_org/links/current')))
    await assertFails(
      setDoc(doc(bob, 'children/child_org/links/current'), { status: 'active', orgId: 'org1' })
    )
    await assertFails(deleteDoc(doc(bob, 'children/child_org/organizations/org1')))
    await assertFails(getDoc(doc(asAnon(), 'children/child_org/links/current')))
  })

  it('treats a standalone parent (child id = own uid) as the owner of that link', async () => {
    const alice = asAlice()

    await assertSucceeds(
      setDoc(doc(alice, 'children/alice/links/current'), { status: 'pending', orgId: 'org1' })
    )
    await assertSucceeds(getDoc(doc(alice, 'children/alice/links/current')))
    await assertFails(
      setDoc(doc(asBob(), 'children/alice/links/current'), { status: 'active', orgId: 'org1' })
    )
  })

  it('does not trust a child record that points at an organization the user is not a parent in', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'children/child_other'), { organizationId: 'org2' })
      await setDoc(doc(db, 'organizations/org2/children/child_other'), {
        parentUserId: 'someone_else',
      })
    })

    await assertFails(getDoc(doc(asAlice(), 'children/child_other/links/current')))
  })

  it('treats a child with no organization as unreachable', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'children/orphan'), { name: 'No org' })
    })

    await assertFails(getDoc(doc(asAlice(), 'children/orphan/links/current')))
  })
})

describe('specialists/{uid}', () => {
  beforeEach(async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'specialists/pub'), {
        isPublic: true,
        fullName: 'Public Pro',
        role: 'specialist',
        orgId: 'org1',
      })
      await setDoc(doc(db, 'specialists/priv'), {
        isPublic: false,
        fullName: 'Private Pro',
        role: 'org_admin',
        orgId: 'org1',
      })
      await setDoc(doc(db, 'specialists/alice'), {
        isPublic: false,
        fullName: 'Alice',
        role: 'specialist',
        orgId: 'org1',
      })
      await setDoc(doc(db, 'specialists/alice/organizations/org1'), {
        role: 'specialist',
        status: 'active',
      })
    })
  })

  it('shows public profiles to everyone, including guests, and hides private ones', async () => {
    await assertSucceeds(getDoc(doc(asAnon(), 'specialists/pub')))
    await assertSucceeds(getDoc(doc(asBob(), 'specialists/pub')))
    await assertFails(getDoc(doc(asAnon(), 'specialists/priv')))
    await assertFails(getDoc(doc(asBob(), 'specialists/priv')))
  })

  it('lets the app list public specialists, but never the whole collection', async () => {
    await assertSucceeds(
      getDocs(query(collection(asAnon(), 'specialists'), where('isPublic', '==', true)))
    )
    await assertSucceeds(
      getDocs(query(collection(asBob(), 'specialists'), where('isPublic', '==', true)))
    )
    await assertFails(getDocs(collection(asBob(), 'specialists')))
    await assertFails(getDocs(collection(asAnon(), 'specialists')))
  })

  it('lets a specialist read and edit their own profile fields', async () => {
    const alice = asAlice()

    await assertSucceeds(getDoc(doc(alice, 'specialists/alice')))
    await assertSucceeds(
      setDoc(
        doc(alice, 'specialists/alice'),
        { isPublic: true, fullName: 'Alice K', bio: 'Hi', avatarUrl: 'u', updatedAt: 'now' },
        { merge: true }
      )
    )
  })

  it('does not let a specialist change role, current organization or e-mail', async () => {
    const alice = asAlice()

    await assertFails(updateDoc(doc(alice, 'specialists/alice'), { role: 'org_admin' }))
    await assertFails(updateDoc(doc(alice, 'specialists/alice'), { orgId: 'org-of-someone-else' }))
    await assertFails(updateDoc(doc(alice, 'specialists/alice'), { email: 'x@y.z' }))
  })

  it("does not let anyone edit another specialist's profile", async () => {
    await assertFails(updateDoc(doc(asBob(), 'specialists/alice'), { bio: 'defaced' }))
    await assertFails(updateDoc(doc(asBob(), 'specialists/pub'), { bio: 'defaced' }))
  })

  it('only allows creating a profile with profile fields', async () => {
    const bob = asBob()

    await assertSucceeds(setDoc(doc(bob, 'specialists/bob'), { isPublic: false, fullName: 'Bob' }))
    await assertFails(setDoc(doc(bob, 'specialists/bob2'), { isPublic: false })) // wrong uid
    await assertFails(
      setDoc(doc(env.authenticatedContext('carol').firestore(), 'specialists/carol'), {
        role: 'org_admin',
        orgId: 'org1',
      })
    )
  })

  it('keeps the membership index and groups server-only (the backend uses them to restore access)', async () => {
    const alice = asAlice()

    await assertFails(getDoc(doc(alice, 'specialists/alice/organizations/org1')))
    await assertFails(
      setDoc(doc(alice, 'specialists/alice/organizations/org-evil'), {
        role: 'org_admin',
        status: 'active',
      })
    )
    await assertFails(setDoc(doc(alice, 'specialists/alice/groups/g1'), { orgId: 'org1' }))
  })
})

describe('system/appConfig (maintenance and force-update gate)', () => {
  beforeEach(async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'system/appConfig'), { maintenance: { enabled: false } })
      await setDoc(doc(db, 'system/secrets'), { key: 'do-not-read' })
      await setDoc(doc(db, 'users/admin_role'), { platformRole: 'platform_admin' })
    })
  })

  it('is readable before sign-in, because the app checks it on start-up', async () => {
    await assertSucceeds(getDoc(doc(asAnon(), 'system/appConfig')))
    await assertSucceeds(getDoc(doc(asBob(), 'system/appConfig')))
  })

  it('exposes no other system document', async () => {
    await assertFails(getDoc(doc(asBob(), 'system/secrets')))
    await assertFails(getDoc(doc(asAnon(), 'system/secrets')))
    await assertFails(getDocs(collection(asBob(), 'system')))
  })

  it('can be changed by a platform admin (custom claim or the App Control role flag)', async () => {
    await assertSucceeds(
      setDoc(doc(asClaimAdmin(), 'system/appConfig'), { maintenance: { enabled: true } })
    )
    await assertSucceeds(
      setDoc(doc(asRoleAdmin(), 'system/appConfig'), { maintenance: { enabled: false } })
    )
  })

  it('cannot be changed by anyone else — including someone who claims to be admin in their own record', async () => {
    await assertFails(setDoc(doc(asBob(), 'system/appConfig'), { maintenance: { enabled: true } }))
    await assertFails(setDoc(doc(asAnon(), 'system/appConfig'), { maintenance: { enabled: true } }))

    // Bob tries to promote himself first, then change the config.
    await assertFails(setDoc(doc(asBob(), 'users/bob'), { platformRole: 'platform_admin' }))
    await assertFails(setDoc(doc(asBob(), 'system/appConfig'), { maintenance: { enabled: true } }))
  })
})
