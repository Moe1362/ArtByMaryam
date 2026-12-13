import { useEffect, useRef, useState } from 'react'
import presets from './presets'
import { createRenderer } from './renderer'
import './GridWarp.css'

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

/**
 * A word (or a picture) read through a coarse grid that the pointer drags.
 *
 * Every square cell carries an offset. Moving the pointer pushes the cells
 * near it along with it — faster moves push harder — and each cell then
 * eases back home on its own. Because a cell shifts as one block, the word
 * shears into stepped slices along the pointer's path and knits back
 * together behind it.
 */
export default function GridWarp({
  text = 'Solva',
  /* An image to warp instead of the word. */
  image,
  preset = 'paper',
  theme,
  label,

  /* Width / height. Leave null to fill the parent's height instead. */
  aspect = 1.729,

  /* --- type ----------------------------------------------------------------- */
  fontFamily = "'Outfit', 'Inter', sans-serif",
  fontWeight = 500,
  /* Cap height of the word, fraction of the component's height (long words
     shrink to fit the width). */
  fontSize = 0.36,
  uppercase = true,
  /* Extra space between letters, fraction of the font size. */
  tracking = 0.02,

  /* --- the grid --------------------------------------------------------------- */
  /* Cells across the component; rows follow so the cells stay square. */
  cells = 38,
  /* Cells around the pointer that it drags, radius. */
  radius = 4.5,
  /* How strongly a move pushes the cells, 1 is the default. */
  strength = 1,
  /* How quickly cells settle back home, per second. */
  relax = 2.2,
  /* Largest offset any cell can reach, fraction of the component's width. */
  maxShift = 0.2,

  className = '',
  style,
  ...rest
}) {
  const colours = { ...(presets[preset] || presets.paper), ...theme }
  const [noGL, setNoGL] = useState(false)
  const rootRef = useRef(null)
  const canvasRef = useRef(null)

  const props = useRef(null)
  props.current = {
    text, image, fontFamily, fontWeight, fontSize, uppercase, tracking, cells, radius, strength, relax,
    maxShift, colours,
  }

  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return undefined
    let renderer = null
    try {
      renderer = createRenderer(canvas)
    } catch (err) {
      if (typeof console !== 'undefined') console.warn(err)
    }
    if (!renderer) {
      setNoGL(true)
      return undefined
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const s = {
      W: 0, H: 0, dpr: 1, key: '', fontsReady: false, img: null, imgSrc: '',
      cols: 0, rows: 0, ox: new Float32Array(0), oy: new Float32Array(0), bytes: new Uint8Array(0),
      px: 0, py: 0, inside: false, prev: null,
    }

    const resize = () => {
      const r = root.getBoundingClientRect()
      s.dpr = Math.min(2, window.devicePixelRatio || 1)
      s.W = Math.max(1, Math.round(r.width * s.dpr))
      s.H = Math.max(1, Math.round(r.height * s.dpr))
      if (canvas.width !== s.W) canvas.width = s.W
      if (canvas.height !== s.H) canvas.height = s.H
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(root)

    /* --- the picture ------------------------------------------------------ */
    const drawWord = (p) => {
      const c = document.createElement('canvas')
      c.width = s.W
      c.height = s.H
      const ctx = c.getContext('2d')
      const word = p.uppercase ? p.text.toUpperCase() : p.text
      const chars = [...word]
      /* Fit: cap height `fontSize` of the height, or 86% of the width. */
      ctx.font = `${p.fontWeight} 100px ${p.fontFamily}`
      const m = ctx.measureText('H')
      const cap = m.actualBoundingBoxAscent || 72
      let px = (p.fontSize * s.H * 100) / cap
      const widthAt = (size) => {
        ctx.font = `${p.fontWeight} ${size}px ${p.fontFamily}`
        return chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + p.tracking * size * (chars.length - 1)
      }
      const wFull = widthAt(px)
      if (wFull > s.W * 0.86) px *= (s.W * 0.86) / wFull
      const total = widthAt(px)
      ctx.fillStyle = p.colours.ink
      ctx.textBaseline = 'alphabetic'
      /* Centre the caps, not the em box. */
      const capPx = (cap / 100) * px
      const y = s.H / 2 + capPx / 2
      let x = (s.W - total) / 2
      for (const ch of chars) {
        ctx.fillText(ch, x, y)
        x += ctx.measureText(ch).width + p.tracking * px
      }
      return c
    }

    const rebuild = () => {
      const p = props.current
      if (p.image) {
        if (s.imgSrc !== p.image) {
          s.imgSrc = p.image
          s.img = null
          const img = new Image()
          img.crossOrigin = 'anonymous'
          img.onload = () => {
            if (s.imgSrc !== p.image) return
            s.img = img
            s.key = ''
          }
          img.src = p.image
        }
        const key = `img|${p.image}|${!!s.img}`
        if (key === s.key || !s.img) return
        s.key = key
        renderer.setPicture(s.img, s.img.naturalWidth / s.img.naturalHeight || 1)
        return
      }
      const key = [s.W, s.H, p.text, p.fontFamily, p.fontWeight, p.fontSize, p.uppercase, p.tracking,
        p.colours.ink, s.fontsReady].join('|')
      if (key === s.key) return
      s.key = key
      renderer.setPicture(drawWord(p), s.W / s.H)
    }
    const font = props.current
    const fontLoad = document.fonts
      ? document.fonts.load(`${font.fontWeight} 100px ${font.fontFamily}`).catch(() => {})
      : Promise.resolve()
    fontLoad.then(() => document.fonts?.ready).then(() => (s.fontsReady = true))

    const grid = () => {
      const p = props.current
      const cols = Math.max(4, Math.round(p.cells))
      const rows = Math.max(2, Math.round((cols * s.H) / s.W))
      if (cols === s.cols && rows === s.rows) return
      s.cols = cols
      s.rows = rows
      s.ox = new Float32Array(cols * rows)
      s.oy = new Float32Array(cols * rows)
      s.bytes = new Uint8Array(cols * rows * 4).fill(128)
    }

    /* --- input ------------------------------------------------------------ */
    const onMove = (e) => {
      s.px = e.clientX
      s.py = e.clientY
      s.inside = true
    }
    const onLeave = () => {
      s.inside = false
      s.prev = null
    }
    root.addEventListener('pointermove', onMove)
    root.addEventListener('pointerdown', onMove)
    root.addEventListener('pointerleave', onLeave)
    root.addEventListener('pointercancel', onLeave)

    /* --- frame -------------------------------------------------------------- */
    let raf = 0
    let last = performance.now()
    let visible = true
    let idle = false

    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(1 / 30, (now - last) / 1000)
      last = now
      if (!visible || dt <= 0) return
      const p = props.current
      rebuild()
      grid()
      const { cols, rows, ox, oy, bytes } = s
      const max = p.maxShift

      let moved = false
      if (s.inside && !reduce.matches) {
        /* One layout read per frame converts the stored client point. */
        const r = root.getBoundingClientRect()
        const u = (s.px - r.left) / r.width
        const v = (s.py - r.top) / r.height
        if (s.prev) {
          /* Cap a single frame's push: re-entering far away must not fling
             the whole grid. */
          const du = clamp(u - s.prev.u, -0.08, 0.08)
          const dv = clamp(v - s.prev.v, -0.08, 0.08)
          if (du || dv) {
            moved = true
            const R = p.radius
            const gx = u * cols
            const gy = v * rows
            const i0 = Math.max(0, Math.floor(gx - R - 1))
            const i1 = Math.min(cols - 1, Math.ceil(gx + R + 1))
            const j0 = Math.max(0, Math.floor(gy - R - 1))
            const j1 = Math.min(rows - 1, Math.ceil(gy + R + 1))
            const k = 2.5 * p.strength
            for (let j = j0; j <= j1; j++) {
              for (let i = i0; i <= i1; i++) {
                const d = Math.hypot(i + 0.5 - gx, j + 0.5 - gy)
                if (d > R) continue
                /* Broad shoulder: most of the radius drags almost fully. */
                const w = 1 - (d / R) ** 2
                const n = j * cols + i
                ox[n] = clamp(ox[n] + du * k * w, -max, max)
                oy[n] = clamp(oy[n] + dv * k * w, -max, max)
              }
            }
          }
        }
        s.prev = { u, v }
      }

      /* Every cell eases home. */
      const decay = Math.exp(-dt * (reduce.matches ? 30 : p.relax))
      let energy = 0
      for (let n = 0; n < ox.length; n++) {
        ox[n] *= decay
        oy[n] *= decay
        /* Snap home once under about a fifth of a pixel. */
        if (Math.abs(ox[n]) < 2e-4) ox[n] = 0
        if (Math.abs(oy[n]) < 2e-4) oy[n] = 0
        energy += Math.abs(ox[n]) + Math.abs(oy[n])
        bytes[n * 4] = Math.round(128 + (ox[n] / max) * 127)
        bytes[n * 4 + 1] = Math.round(128 + (oy[n] / max) * 127)
      }

      /* At rest and untouched: nothing new to draw. */
      const still = energy === 0 && !moved
      if (still && idle && s.drawnKey === s.key) return
      idle = still
      s.drawnKey = s.key
      renderer.render(bytes, cols, rows, { max, background: p.colours.background })
    }
    raf = requestAnimationFrame(frame)

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      last = performance.now()
      idle = false
    })
    io.observe(root)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      ro.disconnect()
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerdown', onMove)
      root.removeEventListener('pointerleave', onLeave)
      root.removeEventListener('pointercancel', onLeave)
      renderer.destroy()
      renderer = null
    }
    /* Mount-only. Live values are read through props.current. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const vars = {
    '--gw-bg': colours.background,
    '--gw-ink': colours.ink,
    '--gw-font': fontFamily,
    '--gw-weight': fontWeight,
    ...(aspect ? { aspectRatio: aspect } : { height: '100%' }),
    ...style,
  }

  return (
    <div
      ref={rootRef}
      className={`gw ${noGL ? 'gw--flat' : ''} ${uppercase ? 'gw--caps' : ''} ${className}`.trim().replace(/\s+/g, ' ')}
      style={vars}
      {...rest}
    >
      {!noGL && <canvas ref={canvasRef} className="gw__canvas" aria-hidden="true" />}
      {image ? (
        noGL ? <img className="gw__image" src={image} alt={label || ''} /> : <span className="gw__sr">{label}</span>
      ) : (
        <h1 className="gw__word">{text}</h1>
      )}
    </div>
  )
}
