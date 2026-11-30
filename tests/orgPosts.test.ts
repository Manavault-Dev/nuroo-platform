import { describe, it, expect } from 'vitest'
import {
  coverOf,
  filterPosts,
  hasPicture,
  type OrgPost,
  BODY_MAX,
  MAX_PHOTO_BYTES,
  REACTION_KINDS,
  reactionTotal,
  photoProblem,
  EMPTY_DRAFT,
  TITLE_MAX,
  allowedAudiences,
  buildCreateInput,
  resolvePostType,
  validateDraft,
  type DraftContext,
  type PostDraft,
} from '../lib/b2b/orgPosts'

const ctx = (isAdmin: boolean): DraftContext => ({
  isAdmin,
  groups: [
    { id: 'g1', name: 'Утро', ownerId: 'spec1' },
    { id: 'g2', name: 'Без владельца' },
  ],
  children: [{ id: 'c1', name: 'Адам' }],
})

const draft = (over: Partial<PostDraft>): PostDraft => ({
  ...EMPTY_DRAFT,
  audienceType: 'organization',
  body: 'Текст',
  ...over,
})

describe('who may address whom', () => {
  it('admins can address everyone, specialists only groups and children', () => {
    expect(allowedAudiences(true)).toEqual(['organization', 'group', 'child'])
    expect(allowedAudiences(false)).toEqual(['group', 'child'])
  })

  it('a specialist cannot publish to the whole organization', () => {
    expect(validateDraft(draft({ audienceType: 'organization' }), ctx(false))).toContain(
      'audienceNotAllowed'
    )
    expect(validateDraft(draft({ audienceType: 'organization' }), ctx(true))).toEqual([])
  })
})

describe('validateDraft', () => {
  it('needs an audience', () => {
    expect(validateDraft(draft({ audienceType: null }), ctx(true))).toContain('audienceRequired')
  })

  it('needs a real group, and an admin needs the group owner to be known', () => {
    expect(validateDraft(draft({ audienceType: 'group', groupId: '' }), ctx(true))).toContain(
      'groupRequired'
    )
    expect(validateDraft(draft({ audienceType: 'group', groupId: 'nope' }), ctx(true))).toContain(
      'groupRequired'
    )
    expect(validateDraft(draft({ audienceType: 'group', groupId: 'g2' }), ctx(true))).toContain(
      'groupOwnerUnknown'
    )
    // a specialist's own groups do not need an owner id
    expect(validateDraft(draft({ audienceType: 'group', groupId: 'g2' }), ctx(false))).toEqual([])
  })

  it('needs a real child', () => {
    expect(validateDraft(draft({ audienceType: 'child', childId: '' }), ctx(false))).toContain(
      'childRequired'
    )
    expect(validateDraft(draft({ audienceType: 'child', childId: 'c1' }), ctx(false))).toEqual([])
  })

  it('needs text, within the limit; blank text does not count', () => {
    expect(validateDraft(draft({ body: '   ' }), ctx(true))).toContain('bodyRequired')
    expect(validateDraft(draft({ body: 'x'.repeat(BODY_MAX + 1) }), ctx(true))).toContain(
      'bodyTooLong'
    )
    expect(validateDraft(draft({ body: 'x'.repeat(BODY_MAX) }), ctx(true))).toEqual([])
  })

  it('the title is optional but limited', () => {
    expect(validateDraft(draft({ title: '' }), ctx(true))).toEqual([])
    expect(validateDraft(draft({ title: 'x'.repeat(TITLE_MAX + 1) }), ctx(true))).toContain(
      'titleTooLong'
    )
  })
})

describe('post type follows the audience', () => {
  it('news about one child is always a child update', () => {
    expect(resolvePostType({ audienceType: 'child', type: 'announcement' })).toBe('child_update')
  })

  it('other audiences use the chosen type', () => {
    expect(resolvePostType({ audienceType: 'group', type: 'activity_update' })).toBe(
      'activity_update'
    )
    expect(resolvePostType({ audienceType: 'organization', type: 'announcement' })).toBe(
      'announcement'
    )
  })
})

describe('buildCreateInput', () => {
  it('an admin names the group owner', () => {
    const input = buildCreateInput(
      draft({ audienceType: 'group', groupId: 'g1', type: 'activity_update', title: ' Лепка ' }),
      ctx(true)
    )
    expect(input).toEqual({
      type: 'activity_update',
      title: 'Лепка',
      body: 'Текст',
      audience: { type: 'group', groupId: 'g1', groupOwnerId: 'spec1' },
    })
  })

  it('a specialist does not send an owner id', () => {
    const input = buildCreateInput(draft({ audienceType: 'group', groupId: 'g1' }), ctx(false))
    expect(input.audience).toEqual({ type: 'group', groupId: 'g1' })
  })

  it('a child post carries only the child and is a child update', () => {
    const input = buildCreateInput(draft({ audienceType: 'child', childId: 'c1' }), ctx(false))
    expect(input.type).toBe('child_update')
    expect(input.audience).toEqual({ type: 'child', childId: 'c1' })
  })

  it('leaves out an empty title and trims the text', () => {
    const input = buildCreateInput(draft({ body: '  привет  ', title: '  ' }), ctx(true))
    expect(input.title).toBeUndefined()
    expect(input.body).toBe('привет')
  })
})

describe('photos in a draft', () => {
  it('a post of only photos is fine; a post of nothing is not', () => {
    const withPhotos = { ...ctx(true), photoCount: 2 }
    expect(validateDraft(draft({ body: '' }), withPhotos)).toEqual([])
    expect(validateDraft(draft({ body: '' }), ctx(true))).toContain('bodyRequired')
    expect(validateDraft(draft({ body: '  ' }), { ...ctx(true), photoCount: 0 })).toContain(
      'bodyRequired'
    )
  })

  it('still limits the text length when there are photos', () => {
    const withPhotos = { ...ctx(true), photoCount: 1 }
    expect(validateDraft(draft({ body: 'x'.repeat(BODY_MAX + 1) }), withPhotos)).toContain(
      'bodyTooLong'
    )
  })

  it('sends the ids of the uploaded photos, and nothing when there are none', () => {
    const withIds = buildCreateInput(draft({ body: 'Лепка' }), ctx(true), ['m1', 'm2'])
    expect(withIds.mediaIds).toEqual(['m1', 'm2'])

    const without = buildCreateInput(draft({ body: 'Лепка' }), ctx(true))
    expect(without.mediaIds).toBeUndefined()
  })
})

describe('photoProblem', () => {
  it('accepts JPEG, PNG and WebP within the size limit', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(photoProblem({ type, size: 1000 })).toBeNull()
    }
    expect(photoProblem({ type: 'image/jpeg', size: MAX_PHOTO_BYTES })).toBeNull()
  })

  it('refuses other types — including SVG, which can carry scripts', () => {
    for (const type of ['image/svg+xml', 'image/gif', 'application/pdf', 'text/html', '']) {
      expect(photoProblem({ type, size: 1000 })).toBe('type')
    }
  })

  it('refuses a file over the limit', () => {
    expect(photoProblem({ type: 'image/jpeg', size: MAX_PHOTO_BYTES + 1 })).toBe('size')
  })
})

describe('reactionTotal', () => {
  it('adds up every kind and treats "nothing" as zero', () => {
    expect(reactionTotal(undefined)).toBe(0)
    expect(reactionTotal({})).toBe(0)
    expect(reactionTotal({ heart: 3, clap: 1 })).toBe(4)
  })

  it('knows the same reaction kinds as the server', () => {
    expect(REACTION_KINDS).toEqual(['heart', 'like', 'clap'])
  })
})

describe('browsing many posts', () => {
  const post = (over: Partial<OrgPost>): OrgPost => ({
    id: 'p',
    type: 'announcement',
    audienceType: 'organization',
    title: null,
    body: '',
    media: [],
    authorName: 'Айгуль',
    authorRole: 'specialist',
    createdAt: '2026-11-29T10:00:00Z',
    updatedAt: '2026-11-29T10:00:00Z',
    ...over,
  })
  const posts = [
    post({ id: 'a', type: 'announcement', title: 'Выходной в пятницу', body: 'Занятий не будет' }),
    post({ id: 'b', type: 'activity_update', title: 'Лепка', body: 'Лепили из глины зверей' }),
    post({ id: 'c', type: 'child_update', body: 'Адам сегодня молодец', authorName: 'Бермет' }),
  ]
  const ids = (list: OrgPost[]) => list.map((p) => p.id)

  it('shows everything when nothing is filtered, in the same order', () => {
    expect(ids(filterPosts(posts, { type: 'all', query: '' }))).toEqual(['a', 'b', 'c'])
    expect(ids(filterPosts(posts, { type: 'all', query: '   ' }))).toEqual(['a', 'b', 'c'])
  })

  it('filters by type', () => {
    expect(ids(filterPosts(posts, { type: 'activity_update', query: '' }))).toEqual(['b'])
    expect(ids(filterPosts(posts, { type: 'child_update', query: '' }))).toEqual(['c'])
  })

  it('searches the title, the text and the author, ignoring case', () => {
    expect(ids(filterPosts(posts, { type: 'all', query: 'ЛЕПКА' }))).toEqual(['b'])
    expect(ids(filterPosts(posts, { type: 'all', query: 'глины' }))).toEqual(['b'])
    expect(ids(filterPosts(posts, { type: 'all', query: 'бермет' }))).toEqual(['c'])
  })

  it('needs every word of the search, in any order', () => {
    expect(ids(filterPosts(posts, { type: 'all', query: 'зверей  лепили' }))).toEqual(['b'])
    expect(ids(filterPosts(posts, { type: 'all', query: 'лепили пятницу' }))).toEqual([])
  })

  it('combines the type and the search', () => {
    expect(ids(filterPosts(posts, { type: 'announcement', query: 'лепка' }))).toEqual([])
    expect(ids(filterPosts(posts, { type: 'announcement', query: 'выходной' }))).toEqual(['a'])
  })

  it('a gallery tile shows the first photo, or nothing for a text post', () => {
    expect(coverOf(post({ media: [] }))).toBeNull()
    const photo = { id: 'm1', width: 1, height: 1 }
    expect(coverOf(post({ media: [photo, { ...photo, id: 'm2' }] }))).toEqual({
      media: photo,
      isVideo: false,
      count: 2,
    })
  })

  it('knows a video from a photo, and a video without a poster has no picture to show', () => {
    const video = { id: 'v', width: 1280, height: 720, kind: 'video' as const, duration: 30 }
    const withPoster = coverOf(post({ media: [{ ...video, hasPoster: true }] }))!
    const without = coverOf(post({ media: [{ ...video, hasPoster: false }] }))!
    expect(withPoster.isVideo).toBe(true)
    expect(hasPicture(withPoster)).toBe(true)
    expect(hasPicture(without)).toBe(false)
    expect(hasPicture(coverOf(post({ media: [{ id: 'm', width: 1, height: 1 }] }))!)).toBe(true)
  })
})
