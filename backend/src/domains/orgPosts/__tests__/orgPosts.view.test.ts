import { describe, expect, it } from 'vitest'

import { POST_TYPES, toPostView } from '../orgPosts.service.js'

describe('toPostView: the type sent to the app', () => {
  it.each(POST_TYPES)('keeps %s', (type) => {
    expect(toPostView('p1', { type }).type).toBe(type)
  })

  it.each([['news'], [''], [undefined], [null], [7]])(
    'turns an unknown type (%j) into an announcement, so old apps can draw it',
    (type) => {
      expect(toPostView('p1', { type }).type).toBe('announcement')
    }
  )
})
