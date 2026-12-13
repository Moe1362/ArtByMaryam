import { bindQuad, createProgram, createQuad, hexToRgb } from '../../lib/gl'
import { frag, vert } from './shaders'

function setParams(gl, filter) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
}

/** The GL side of <GridWarp />. Returns null without WebGL. */
export function createRenderer(canvas) {
  const attrs = { alpha: false, antialias: false, depth: false, stencil: false }
  const gl = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs)
  if (!gl) return null

  let lost = false
  let res = null
  let picture = null // { source, aspect }
  let fieldSize = [0, 0]

  function uploadPicture() {
    if (!res || !picture) return
    gl.bindTexture(gl.TEXTURE_2D, res.picture)
    /* Straight alpha: the shader blends the picture over the background
       itself, so a text canvas drawn in one colour keeps that colour right
       out to its anti-aliased edges. */
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture.source)
    setParams(gl, gl.LINEAR)
  }

  function build() {
    res = {
      prog: createProgram(gl, vert, frag, 'GridWarp'),
      quad: createQuad(gl),
      picture: gl.createTexture(),
      field: gl.createTexture(),
    }
    gl.bindTexture(gl.TEXTURE_2D, res.field)
    setParams(gl, gl.NEAREST)
    fieldSize = [0, 0]
    uploadPicture()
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
    /** `source`: canvas or image; `aspect`: its width / height. */
    setPicture(source, aspect) {
      picture = { source, aspect }
      if (res && !lost) uploadPicture()
    },

    /** `bytes`: cols × rows × 4 (R, G offset; 128 = none). */
    render(bytes, cols, rows, s) {
      if (lost || !res || !picture) return
      const W = canvas.width
      const H = canvas.height
      if (!W || !H) return
      gl.viewport(0, 0, W, H)
      const { u, p } = res.prog
      gl.useProgram(p)
      bindQuad(gl, res.quad)

      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, res.field)
      if (fieldSize[0] !== cols || fieldSize[1] !== rows) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
        fieldSize = [cols, rows]
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      }
      gl.uniform1i(u.uField, 1)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, res.picture)
      gl.uniform1i(u.uPicture, 0)

      const ta = W / H
      let sx = 1
      let sy = 1
      if (picture.aspect > ta) sx = ta / picture.aspect
      else sy = picture.aspect / ta
      gl.uniform4f(u.uCrop, (1 - sx) / 2, (1 - sy) / 2, sx, sy)
      gl.uniform2f(u.uGrid, cols, rows)
      gl.uniform1f(u.uMax, s.max)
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
        gl.deleteTexture(res.picture)
        gl.deleteTexture(res.field)
        gl.deleteBuffer(res.quad)
        gl.deleteProgram(res.prog.p)
      }
      res = null
      picture = null
    },
  }
}
