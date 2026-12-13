/**
 * GLSL ES 1.00 for <MarbleScroll />.
 *
 * The pictures are stacked in one tall column, a screen each, with a black
 * screen before the first and after the last. uScroll is how many screens
 * down the column the top of the view is. A pixel at height y (0 top … 1
 * bottom) sits at column position c = uScroll + y; its picture is floor(c)
 * and it reads that picture at v = c − floor(c), so the pictures travel up
 * with the page.
 *
 * Two things happen near every seam (integer c):
 *  - the seam is torn: c is pushed up or down by noise along x, so one
 *    picture breaks into the next along a ragged, drifting edge;
 *  - the pictures melt: their read position is domain-warped by layered
 *    noise, folded back on itself, into marbling — strongest when the seam
 *    sits mid-screen and when the page is moving fast.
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

uniform sampler2D uTex[6];   // pictures, in order (unbound slots unused)
uniform vec4 uCrop[6];       // cover-fit crop per picture
uniform float uReady[6];
uniform float uCount;        // pictures in the column
uniform float uScroll;       // screens from the column's top to the view's top
uniform float uAspect;       // view width / height
uniform float uTime;
uniform float uMelt;         // marbling strength, 0–2
uniform float uTear;         // seam raggedness, screens
uniform float uReach;        // how far from a seam the melt spreads, screens
uniform float uSpeed;        // recent scroll speed, screens / second, smoothed
uniform vec3 uBg;

float hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.02 + 7.3;
    a *= 0.5;
  }
  return v;
}

/* GLSL ES 1.00 cannot index a sampler array with a variable, so pick by
   unrolled comparison. */
vec3 pick(float k, vec2 uv) {
  uv = clamp(uv, 0.0, 1.0);
  if (k < 0.5) return uReady[0] > 0.5 ? texture2D(uTex[0], uCrop[0].xy + uv * uCrop[0].zw).rgb : uBg;
  if (k < 1.5) return uReady[1] > 0.5 ? texture2D(uTex[1], uCrop[1].xy + uv * uCrop[1].zw).rgb : uBg;
  if (k < 2.5) return uReady[2] > 0.5 ? texture2D(uTex[2], uCrop[2].xy + uv * uCrop[2].zw).rgb : uBg;
  if (k < 3.5) return uReady[3] > 0.5 ? texture2D(uTex[3], uCrop[3].xy + uv * uCrop[3].zw).rgb : uBg;
  if (k < 4.5) return uReady[4] > 0.5 ? texture2D(uTex[4], uCrop[4].xy + uv * uCrop[4].zw).rgb : uBg;
  return uReady[5] > 0.5 ? texture2D(uTex[5], uCrop[5].xy + uv * uCrop[5].zw).rgb : uBg;
}

/* Column slot → colour: slot 0 and slot count+1 are the black screens. */
vec3 slot(float s, vec2 uv) {
  float k = s - 1.0;
  if (k < 0.0 || k > uCount - 1.0) return uBg;
  return pick(k, uv);
}

void main() {
  vec2 uv = vUv;
  float c = uScroll + uv.y;
  float seam = floor(c + 0.5);              // nearest seam
  float off = c - seam;                     // signed distance to it, screens

  /* Melt: broad near a seam, strongest with the seam mid-screen, boosted by
     scrolling. */
  float near = exp(-pow(off / max(uReach, 0.01), 2.0));
  /* Gone entirely once the seam reaches the edge of the view, so a picture
     scrolled into place is clean. */
  float mid = 1.0 - smoothstep(0.05, 0.5, abs(seam - (uScroll + 0.5)));
  float energy = uMelt * near * mid * (1.0 + min(uSpeed, 2.0) * 0.6);
  /* No seams beyond the black screens at either end. */
  energy *= step(0.5, seam) * step(seam, uCount + 1.5);

  /* Folded domain warp: noise of noise, so colours swirl into marbling. */
  vec2 p = vec2(uv.x * uAspect, c) * 2.2 + seam * 13.7;
  float t = uTime * 0.12;
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, -t)));
  vec2 r = vec2(fbm(p + 3.5 * q + vec2(1.7, 9.2) + t), fbm(p + 3.5 * q + vec2(8.3, 2.8) - t));
  vec2 warp = (r - 0.5) * 0.55 * energy;

  /* Torn seam: the boundary itself wanders along x. */
  /* Torn hardest mid-view; a seam resting at the view's edge is nearly
     straight, so a settled picture fills the screen. */
  float tear = (fbm(vec2(uv.x * uAspect * 3.0, seam * 5.1 + uTime * 0.05)) - 0.5)
             * uTear * (0.1 + 0.9 * mid) * (0.5 + min(energy, 1.5));
  float ce = c + tear + warp.y * 0.6;
  float s = floor(ce);
  float v = ce - s;

  vec2 suv = vec2(uv.x + warp.x, v + warp.y * 0.4);
  vec3 col = slot(s, suv);

  /* A dark lip along the torn edge, like a wet paper fold. */
  float edge = abs(fract(ce + 0.5) - 0.5);
  col *= mix(0.55, 1.0, smoothstep(0.0, 0.012, edge)) ;

  gl_FragColor = vec4(col, 1.0);
}
`

export const MAX_PICTURES = 6
