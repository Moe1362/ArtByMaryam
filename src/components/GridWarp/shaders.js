/**
 * GLSL ES 1.00 for <GridWarp />.
 *
 * The picture (a word, or an image) is read through a coarse grid of square
 * cells. Each cell holds an offset in a small texture the CPU writes every
 * frame; sampling it with NEAREST filtering keeps every cell's shift uniform,
 * so the picture breaks into stepped blocks instead of bending smoothly.
 */

export const vert = /* glsl */ `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x, 1.0 - aPos.y);   // y down
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
}
`

export const frag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uPicture;
uniform sampler2D uField;   // RG: offset per cell, 128 = none
uniform vec2 uGrid;         // cells across, down
uniform float uMax;         // offset at a byte of 255, in uv units
uniform vec4 uCrop;         // cover-fit crop of the picture
uniform vec3 uBg;

void main() {
  vec2 cell = floor(vUv * uGrid);
  vec4 f = texture2D(uField, (cell + 0.5) / uGrid);
  vec2 off = (f.rg * 255.0 - 128.0) / 127.0 * uMax;
  vec2 uv = vUv - off;
  /* Outside the frame the picture is simply background. */
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {
    gl_FragColor = vec4(uBg, 1.0);
    return;
  }
  vec4 c = texture2D(uPicture, uCrop.xy + uv * uCrop.zw);
  gl_FragColor = vec4(mix(uBg, c.rgb, c.a), 1.0);
}
`
