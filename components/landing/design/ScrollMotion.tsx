'use client'

import { useEffect, useRef } from 'react'
import { passProgress, revealProgress } from './motion'
import './motion.css'

/** Pixels of scrolling each kind of movement takes, from the designer's table. */
const RANGE: Record<string, number> = { rise: 260, side: 300, dark: 420, peek: 320 }
/** An image in a row drifts from this far below its place to as far above. */
const PARALLAX = 60

/** Where the block stands in the document, not counting the movement we give it. */
function documentTop(element: HTMLElement): number {
  let top = 0
  for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement) {
    top += node.offsetTop
  }
  return top
}

/**
 * Ties every `data-motion` block of the page to the scroll position, and draws the reading
 * progress line. Without scripts, or with reduced motion, everything stays where it belongs.
 */
export function ScrollMotion() {
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0

    const draw = () => {
      frame = 0
      const scrollY = window.scrollY
      const viewport = window.innerHeight
      const maxScroll = document.documentElement.scrollHeight - viewport

      document.querySelectorAll<HTMLElement>('[data-motion]').forEach((element) => {
        const kind = element.dataset.motion ?? ''
        const top = documentTop(element)

        if (kind === 'parallax') {
          const passed = passProgress({ top, height: element.offsetHeight, scrollY, viewport })
          element.style.setProperty('--y', `${PARALLAX - 2 * PARALLAX * passed}px`)
          return
        }

        const progress = reduce.matches
          ? 1
          : revealProgress({
              top,
              scrollY,
              viewport,
              maxScroll,
              // a number is counted up until it reaches the middle of the screen
              range: Number(element.dataset.range) || (RANGE[kind] ?? viewport / 2),
              delay: Number(element.dataset.delay) || 0,
            })

        if (kind === 'count') {
          const { prefix = '', to } = element.dataset
          const text = `${prefix}${Math.round(Number(to) * progress)}`
          if (element.textContent !== text) element.textContent = text
          return
        }
        element.style.setProperty('--p', progress.toFixed(3))
      })

      if (bar.current) {
        bar.current.style.transform = `scaleX(${maxScroll > 0 ? scrollY / maxScroll : 0})`
      }
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }

    draw()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    reduce.addEventListener('change', schedule)
    // images, an opened question or a changed filter move everything below them
    const observer = new ResizeObserver(schedule)
    observer.observe(document.body)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      reduce.removeEventListener('change', schedule)
      observer.disconnect()
    }
  }, [])

  return <div ref={bar} className="nm-progress" aria-hidden="true" />
}
