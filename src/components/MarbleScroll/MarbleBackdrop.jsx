import { useEffect, useRef } from 'react'
import { createRenderer } from './renderer'
import { MAX_PICTURES } from './shaders'

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

/**
 * The Marble Scroll column used as a fixed backdrop for the whole page below
 * the hero. Instead of owning (pictures + 2) screens of height, it maps how
 * far the page has scrolled past `startRef` onto the column, so the pictures
 * tear and melt into one another across the full length of the site.
 */
export default function MarbleBackdrop({ images = [], startRef, melt = 1, tear = 0.09, reach = 0.32, speed = 1, background = '#0b0a09' }) {
  const canvasRef = useRef(null)
  const props = useRef(null)
  props.current = { list: images.slice(0, MAX_PICTURES), melt, tear, reach, speed, background }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    let renderer = null
    try {
      renderer = createRenderer(canvas)
    } catch (err) {
      console.warn(err)
    }
    if (!renderer) return undefined

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const s = { t: 0, last: null, vel: 0 }
    for (const src of props.current.list) {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => renderer?.addImage(src, img)
      img.src = src
    }

    const resize = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      const cw = Math.max(1, Math.round(window.innerWidth * dpr))
      const ch = Math.max(1, Math.round(window.innerHeight * dpr))
      if (canvas.width !== cw) canvas.width = cw
      if (canvas.height !== ch) canvas.height = ch
    }
    resize()
    window.addEventListener('resize', resize)

    let raf = 0
    let last = performance.now()
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(1 / 30, (now - last) / 1000)
      last = now
      if (dt <= 0) return
      const p = props.current
      const vh = Math.max(1, window.innerHeight)
      const start = startRef?.current ? startRef.current.offsetTop + startRef.current.offsetHeight : 0
      const span = Math.max(1, document.documentElement.scrollHeight - vh - start)
      /* Still on the hero: the backdrop is covered, nothing to draw. */
      if (window.scrollY + vh < start) return
      const total = p.list.length + 1
      const target = clamp(((window.scrollY - start + vh) / (span + vh)) * total, 0, total)
      if (s.last !== null) {
        const v = Math.abs(target - s.last) / dt
        s.vel += (v - s.vel) * (1 - Math.exp(-dt * (v > s.vel ? 8 : 2)))
      }
      s.last = target
      if (!reduce.matches) s.t += dt * p.speed
      renderer.render(p.list, {
        scroll: target, time: s.t, melt: reduce.matches ? 0 : p.melt, tear: p.tear, reach: p.reach,
        speed: reduce.matches ? 0 : s.vel, background: p.background,
      })
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      renderer.destroy()
      renderer = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="marble-bg" aria-hidden="true">
      <canvas ref={canvasRef} className="marble-bg__canvas" />
      <div className="marble-bg__shade" />
    </div>
  )
}
