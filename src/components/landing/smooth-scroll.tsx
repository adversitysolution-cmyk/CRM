"use client"

import * as React from "react"
import Lenis from "lenis"

/** The running smooth-scroll engine, so other parts of the page can glide to a position. Null when motion is reduced. */
let current: Lenis | null = null
export function getLenis() {
  return current
}

/**
 * Buttery smooth scrolling for the whole landing page (the same engine Locomotive Scroll is built on).
 * It switches itself off for people who ask their device to reduce motion.
 */
export function SmoothScroll() {
  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    })
    current = lenis
    let frame = 0
    const raf = (time: number) => {
      lenis.raf(time)
      frame = requestAnimationFrame(raf)
    }
    frame = requestAnimationFrame(raf)

    // In-page links (#journey, #faq...) glide instead of jumping, leaving room for the sticky header.
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest?.('a[href^="#"]') as HTMLAnchorElement | null
      if (!link) return
      const id = link.getAttribute("href")
      if (!id || id === "#") return
      const target = document.querySelector(id)
      if (!target) return
      event.preventDefault()
      lenis.scrollTo(target as HTMLElement, { offset: -76, duration: 1.4 })
    }
    document.addEventListener("click", onClick)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("click", onClick)
      lenis.destroy()
      current = null
    }
  }, [])
  return null
}
