/** The arithmetic behind the scroll animations of the landing pages. */

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/**
 * How far a block has come into view: 0 as its top meets the bottom of the screen, 1 after `range`
 * pixels of scrolling. A block too close to the end of the page finishes at the end of the page.
 */
export function revealProgress({
  top,
  scrollY,
  viewport,
  range,
  delay = 0,
  maxScroll,
}: {
  /** From the top of the document. */
  top: number
  scrollY: number
  viewport: number
  range: number
  /** Pixels of scrolling to wait before the block starts. */
  delay?: number
  maxScroll: number
}): number {
  const start = top - viewport + delay
  const end = Math.min(start + range, maxScroll)
  return end > start ? clamp((scrollY - start) / (end - start)) : 1
}

/** How far a block is on its way across the screen: 0 entering from below, 1 gone above. */
export function passProgress({
  top,
  height,
  scrollY,
  viewport,
}: {
  top: number
  height: number
  scrollY: number
  viewport: number
}): number {
  return clamp((scrollY + viewport - top) / (viewport + height))
}
