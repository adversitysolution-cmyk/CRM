"use client"

import * as React from "react"

type Node = { x: number; y: number; vx: number; vy: number; r: number }

const TONES = {
  // On blue: soft pale dots and thin lines
  dark: { node: "175,190,255", nodeAlpha: 0.5, line: "150,168,255", lineAlpha: 0.3, mouse: "255,255,255", mouseAlpha: 0.5, area: 10500 },
  // On white: faint brand-blue dots and lines, never bright
  light: { node: "18,18,200", nodeAlpha: 0.3, line: "18,18,200", lineAlpha: 0.11, mouse: "18,18,200", mouseAlpha: 0.26, area: 15500 },
} as const

/**
 * A quiet web of dots and thin lines, like the dots in our logo joining up. Move the mouse across it and the
 * nearest dots connect to your cursor. It pauses when off screen and stays still for people who reduce motion.
 */
export function NetworkBackground({ tone = "light", className = "" }: { tone?: "light" | "dark"; className?: string }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)

  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext("2d")
    if (!context) return
    const palette = TONES[tone]
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const host = (canvas.closest("section") as HTMLElement | null) ?? canvas.parentElement!
    let width = 0
    let height = 0
    let nodes: Node[] = []
    let frame = 0
    let visible = true
    const mouse = { x: -9999, y: -9999, active: false }

    const seed = () => {
      const count = Math.max(16, Math.min(90, Math.floor((width * height) / palette.area)))
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        r: 1.4 + Math.random() * 1.8,
      }))
    }

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const rect = canvas.getBoundingClientRect()
      width = rect.width
      height = rect.height
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      seed()
      draw()
    }

    const LINK = 150
    const REACH = 200

    function draw() {
      context!.clearRect(0, 0, width, height)
      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i]
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j]
          const dx = a.x - b.x
          const dy = a.y - b.y
          const distance = Math.hypot(dx, dy)
          if (distance < LINK) {
            context!.strokeStyle = `rgba(${palette.line},${(1 - distance / LINK) * palette.lineAlpha})`
            context!.lineWidth = 1
            context!.beginPath()
            context!.moveTo(a.x, a.y)
            context!.lineTo(b.x, b.y)
            context!.stroke()
          }
        }
      }
      if (mouse.active) {
        for (const node of nodes) {
          const distance = Math.hypot(node.x - mouse.x, node.y - mouse.y)
          if (distance < REACH) {
            context!.strokeStyle = `rgba(${palette.mouse},${(1 - distance / REACH) * palette.mouseAlpha})`
            context!.lineWidth = 1.2
            context!.beginPath()
            context!.moveTo(mouse.x, mouse.y)
            context!.lineTo(node.x, node.y)
            context!.stroke()
          }
        }
        context!.fillStyle = `rgba(${palette.mouse},${palette.mouseAlpha})`
        context!.beginPath()
        context!.arc(mouse.x, mouse.y, 3, 0, Math.PI * 2)
        context!.fill()
      }
      for (const node of nodes) {
        context!.fillStyle = `rgba(${palette.node},${palette.nodeAlpha})`
        context!.beginPath()
        context!.arc(node.x, node.y, node.r, 0, Math.PI * 2)
        context!.fill()
      }
    }

    function step() {
      for (const node of nodes) {
        node.x += node.vx
        node.y += node.vy
        if (node.x < 0 || node.x > width) node.vx *= -1
        if (node.y < 0 || node.y > height) node.vy *= -1
        if (mouse.active) {
          // Dots lean gently toward the cursor, as if reaching to connect.
          const dx = mouse.x - node.x
          const dy = mouse.y - node.y
          const distance = Math.hypot(dx, dy)
          if (distance < REACH && distance > 30) {
            node.x += (dx / distance) * 0.35
            node.y += (dy / distance) * 0.35
          }
        }
      }
      draw()
    }

    const loop = () => {
      if (visible) step()
      frame = requestAnimationFrame(loop)
    }

    const onMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      mouse.x = event.clientX - rect.left
      mouse.y = event.clientY - rect.top
      mouse.active = mouse.x >= 0 && mouse.x <= width && mouse.y >= 0 && mouse.y <= height
    }
    const onLeave = () => {
      mouse.active = false
    }

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    visibility.observe(canvas)
    resize()
    if (!reduce) {
      host.addEventListener("pointermove", onMove)
      host.addEventListener("pointerleave", onLeave)
      frame = requestAnimationFrame(loop)
    }
    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      visibility.disconnect()
      host.removeEventListener("pointermove", onMove)
      host.removeEventListener("pointerleave", onLeave)
    }
  }, [tone])

  return <canvas ref={canvasRef} aria-hidden className={`pointer-events-none absolute inset-0 size-full ${className}`} />
}
