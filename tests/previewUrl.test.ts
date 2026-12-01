import { afterEach, describe, expect, it, vi } from 'vitest'
import { imagePreviewUrl, isLocalPreviewUrl, releasePreviewUrl } from '@/lib/b2b/previewUrl'

const file = (type: string) => ({ type }) as File

describe('local picture preview', () => {
  afterEach(() => vi.restoreAllMocks())

  it('makes a preview only for images', () => {
    const make = vi.fn(() => 'blob:http://localhost/abc')
    vi.stubGlobal('URL', { createObjectURL: make, revokeObjectURL: vi.fn() })
    expect(imagePreviewUrl(file('image/png'))).toBe('blob:http://localhost/abc')
    expect(imagePreviewUrl(file('application/pdf'))).toBeNull()
    expect(imagePreviewUrl(file(''))).toBeNull()
    expect(make).toHaveBeenCalledTimes(1)
  })

  it('trusts only addresses the browser made for a local file', () => {
    expect(isLocalPreviewUrl('blob:http://localhost/abc')).toBe(true)
    expect(isLocalPreviewUrl('javascript:alert(1)')).toBe(false)
    expect(isLocalPreviewUrl('https://example.com/a.png')).toBe(false)
    expect(isLocalPreviewUrl('data:text/html,<script>1</script>')).toBe(false)
    expect(isLocalPreviewUrl(null)).toBe(false)
    expect(isLocalPreviewUrl(undefined)).toBe(false)
  })

  it('releases only local previews', () => {
    const revoke = vi.fn()
    vi.stubGlobal('URL', { createObjectURL: vi.fn(), revokeObjectURL: revoke })
    releasePreviewUrl('blob:http://localhost/abc')
    releasePreviewUrl('https://example.com/a.png')
    releasePreviewUrl(null)
    expect(revoke).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('blob:http://localhost/abc')
  })
})
