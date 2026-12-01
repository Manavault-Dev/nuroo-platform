/**
 * A local preview of a picture the person has just chosen.
 *
 * The address is made by the browser from the file (`blob:`) and points at memory, not at a
 * page, so it can never carry script. We still insist on it: only images get a preview, and a
 * picture is only shown from an address that really is a `blob:` one.
 */

/** A preview address for an image file, or null when the file is not an image. */
export function imagePreviewUrl(file: File): string | null {
  if (!file.type.startsWith('image/')) return null
  return URL.createObjectURL(file)
}

/** True for an address made by the browser for a local file. */
export function isLocalPreviewUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && url.startsWith('blob:')
}

/** Gives the memory behind a preview back. Safe to call with anything. */
export function releasePreviewUrl(url: string | null | undefined): void {
  if (isLocalPreviewUrl(url)) URL.revokeObjectURL(url)
}
