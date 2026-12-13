import { bindQuad, createProgram, createQuad, hexToRgb, uploadImage } from '../../lib/gl'
import { frag, MAX_PICTURES, vert } from './shaders'

/** The GL side of <MarbleScroll />. Returns null without WebGL. */
export function createRenderer(canvas) {
  const attrs = { alpha: false, antialias: false, depth: false, stencil: false }
  const gl = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs)
  if (!gl) return null

  let lost = false
  let res = null
  const images = new Map()

  function build() {
    const prog = createProgram(gl, vert, frag, 'MarbleScroll')
    /* Active-uniform names only list an array's first element; look every
       element up by name. */
    const at = (name) => Array.from({ length: MAX_PICTURES }, (_, i) => gl.getUniformLocation(prog.p, `${name}[${i}]`))
    res = { prog, quad: createQuad(gl), tex: at('uTex'), crop: at('uCrop'), ready: at('uReady') }
    for (const e of images.values()) e.tex = uploadImage(gl, e.img)
  }

  const onLost = (e) => {
    /* Without preventDefault the browser never offers the context back. */
    e.preventDefault()
    lost = true
    res = null
  }
  const onRestored = () => {
    lost = false
    build()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  build()

  return {
    addImage(key, img) {
      if (images.has(key)) return
      const e = { img, tex: null, aspect: img.naturalWidth / img.naturalHeight || 1 }
      images.set(key, e)
      if (res && !lost) e.tex = uploadImage(gl, img)
    },
    hasImage: (key) => images.has(key),

    /** `keys`: picture keys in column order (up to MAX_PICTURES). */
    render(keys, s) {
      if (lost || !res) return
      const W = canvas.width
      const H = canvas.height
      if (!W || !H) return
      gl.viewport(0, 0, W, H)
      const { u, p } = res.prog
      gl.useProgram(p)
      bindQuad(gl, res.quad)
      const ta = W / H
      for (let i = 0; i < MAX_PICTURES; i++) {
        const e = images.get(keys[i])
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, e?.tex || null)
        gl.uniform1i(res.tex[i], i)
        let sx = 1
        let sy = 1
        if (e) {
          if (e.aspect > ta) sx = ta / e.aspect
          else sy = e.aspect / ta
        }
        gl.uniform4f(res.crop[i], (1 - sx) / 2, (1 - sy) / 2, sx, sy)
        gl.uniform1f(res.ready[i], e?.tex ? 1 : 0)
      }
      gl.uniform1f(u.uCount, Math.min(MAX_PICTURES, keys.length))
      gl.uniform1f(u.uScroll, s.scroll)
      gl.uniform1f(u.uAspect, ta)
      gl.uniform1f(u.uTime, s.time)
      gl.uniform1f(u.uMelt, s.melt)
      gl.uniform1f(u.uTear, s.tear)
      gl.uniform1f(u.uReach, s.reach)
      gl.uniform1f(u.uSpeed, s.speed)
      const bg = hexToRgb(s.background)
      gl.uniform3f(u.uBg, bg[0], bg[1], bg[2])
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },

    destroy() {
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      /* Free what we made, but never loseContext(): under StrictMode the
         remount gets this same context back, dead. */
      if (res && !lost) {
        for (const e of images.values()) if (e.tex) gl.deleteTexture(e.tex)
        gl.deleteBuffer(res.quad)
        gl.deleteProgram(res.prog.p)
      }
      images.clear()
      res = null
    },
  }
}
