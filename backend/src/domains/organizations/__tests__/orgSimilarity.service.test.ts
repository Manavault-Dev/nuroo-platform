import { describe, it, expect } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'

import {
  findSimilarOrganizations,
  nameTokens,
  phoneKey,
  websiteHost,
} from '../orgSimilarity.service.js'

type OrgDoc = Record<string, unknown>

function fakeDb(orgs: Record<string, OrgDoc>): Firestore {
  return {
    collection: () => ({
      get: async () => ({
        docs: Object.entries(orgs).map(([id, data]) => ({ id, data: () => data })),
      }),
    }),
  } as unknown as Firestore
}

const pub = (extra: OrgDoc): OrgDoc => ({
  isPublicMarketplaceEnabled: true,
  isActive: true,
  status: 'unclaimed',
  ...extra,
})

describe('helpers', () => {
  it('drops generic words so "ABC Kids" and "ABC Kids Center" compare equal', () => {
    expect(nameTokens('ABC Kids Center')).toEqual(['abc'])
    expect(nameTokens('ABC Kids')).toEqual(['abc'])
    expect(nameTokens('Центр «Умка»')).toEqual(['умка'])
  })

  it('keeps all words when a name is made only of generic words', () => {
    expect(nameTokens('Детский центр')).toEqual(['детский', 'центр'])
  })

  it('normalizes phone numbers written differently', () => {
    expect(phoneKey('+996 555 123 456')).toBe(phoneKey('0555123456'))
    expect(phoneKey('+996 (555) 123-456')).toBe('555123456')
    expect(phoneKey('12345')).toBeNull()
    expect(phoneKey(undefined)).toBeNull()
  })

  it('compares websites by host only', () => {
    expect(websiteHost('https://www.umka.kg/about')).toBe('umka.kg')
    expect(websiteHost('umka.kg')).toBe('umka.kg')
    expect(websiteHost('')).toBeNull()
  })
})

describe('findSimilarOrganizations', () => {
  it('finds the center a director is trying to add a second time', async () => {
    const db = fakeDb({ imported: pub({ name: 'ABC Kids', city: 'Бишкек' }) })

    const matches = await findSimilarOrganizations(db, { name: 'ABC Kids Center' }, 'director')

    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      orgId: 'imported',
      name: 'ABC Kids',
      city: 'Бишкек',
      claimable: true,
      own: false,
    })
    expect(matches[0].reasons).toContain('same_name')
  })

  it('matches by phone even when the name is completely different', async () => {
    const db = fakeDb({ a: pub({ name: 'Совсем другое', contactPhone: '+996 555 123 456' }) })

    const matches = await findSimilarOrganizations(
      db,
      { name: 'Новый центр', contactPhone: '0555 123 456' },
      'u'
    )

    expect(matches.map((m) => m.reasons)).toEqual([['same_phone']])
  })

  it("matches the other listing's WhatsApp number too", async () => {
    const db = fakeDb({ a: pub({ name: 'Старое', whatsappNumber: '+996700111222' }) })

    const matches = await findSimilarOrganizations(
      db,
      { name: 'Новое', contactPhone: '0700 111 222' },
      'u'
    )

    expect(matches[0].reasons).toContain('same_phone')
  })

  it('matches by website host', async () => {
    const db = fakeDb({ a: pub({ name: 'Один', websiteUrl: 'https://www.umka.kg' }) })

    const matches = await findSimilarOrganizations(
      db,
      { name: 'Другое имя', contactPhone: '+996111', websiteUrl: 'http://umka.kg/contacts' },
      'u'
    )

    expect(matches[0].reasons).toContain('same_website')
  })

  it('reports same name and address as the strongest signal', async () => {
    const db = fakeDb({
      a: pub({ name: 'Центр Умка', address: 'ул. Киевская 95' }),
      b: pub({ name: 'Умка плюс' }),
    })

    const matches = await findSimilarOrganizations(
      db,
      { name: 'Центр Умка', address: 'ул Киевская, 95' },
      'u'
    )

    expect(matches[0].orgId).toBe('a')
    expect(matches[0].reasons).toContain('same_name_address')
    expect(matches.map((m) => m.orgId)).toEqual(['a', 'b'])
  })

  it('does not flag clearly different organizations', async () => {
    const db = fakeDb({
      a: pub({ name: 'Школа танцев «Ритм»', contactPhone: '+996 770 000 111' }),
      b: pub({ name: 'Студия рисования «Палитра»', websiteUrl: 'https://palitra.example' }),
    })

    const matches = await findSimilarOrganizations(
      db,
      {
        name: 'Развивающий центр «Умка»',
        contactPhone: '+996 555 123 456',
        websiteUrl: 'https://umka.kg',
      },
      'u'
    )

    expect(matches).toEqual([])
  })

  it('does not flag two different places that only share a generic word', async () => {
    const db = fakeDb({ a: pub({ name: 'Детский центр Радуга' }) })

    expect(await findSimilarOrganizations(db, { name: 'Детский центр Солнышко' }, 'u')).toEqual([])
  })

  it('never reveals private workspaces or switched-off listings', async () => {
    const db = fakeDb({
      privateOrg: { name: 'Секретный центр', isPublicMarketplaceEnabled: false },
      noFlag: { name: 'Секретный центр' },
      removed: pub({ name: 'Секретный центр', isActive: false }),
    })

    expect(await findSimilarOrganizations(db, { name: 'Секретный центр' }, 'u')).toEqual([])
  })

  it("marks the asking user's own listing and listings that already have an owner", async () => {
    const db = fakeDb({
      mine: pub({ name: 'Умка', createdBy: 'me', status: 'unclaimed' }),
      owned: pub({ name: 'Умка', createdBy: 'someone', status: 'active' }),
    })

    const matches = await findSimilarOrganizations(db, { name: 'Умка' }, 'me')

    const byId = Object.fromEntries(matches.map((m) => [m.orgId, m]))
    expect(byId.mine).toMatchObject({ own: true, claimable: true })
    expect(byId.owned).toMatchObject({ own: false, claimable: false })
  })

  it('returns the best matches first and at most the requested number', async () => {
    const orgs: Record<string, OrgDoc> = {}
    for (let i = 0; i < 8; i++) orgs[`o${i}`] = pub({ name: `Умка ${i}` })
    orgs.phone = pub({ name: 'Другое', contactPhone: '+996 555 123 456' })
    const db = fakeDb(orgs)

    const matches = await findSimilarOrganizations(
      db,
      { name: 'Умка', contactPhone: '0555123456' },
      'u',
      3
    )

    expect(matches).toHaveLength(3)
    expect(matches[0].orgId).toBe('phone')
  })

  it('does not leak the internal score into the result', async () => {
    const db = fakeDb({ a: pub({ name: 'Умка' }) })

    const [match] = await findSimilarOrganizations(db, { name: 'Умка' }, 'u')

    expect(match).not.toHaveProperty('score')
    expect(Object.keys(match).sort()).toEqual(
      ['address', 'claimable', 'city', 'name', 'orgId', 'own', 'reasons'].sort()
    )
  })
})
