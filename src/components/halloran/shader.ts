/**
 * Teo Halloran. Two passes.
 *
 * RING: the nine slides, instanced, round the inside of a ring with the camera at its middle (y up, looking down
 * −z). Each slide sits on one side of a ten-sided ring (the tenth side is behind you): flat at rest, bent onto the
 * circle while the ring turns (uBend), and before that, stacked like a pile of prints in front of you (uDeal per
 * slide: 0 stacked … 1 on the ring). Rounded corners and a hairline edge are cut in the fragment shader.
 *
 * LENS: the ring, drawn into a texture, seen through a lens that bulges with speed (barrel distortion), splits the
 * colours at the edges (chromatic aberration) and smears along the turn (motion blur), over the page colour, with
 * a vignette and a little grain.
 */
export const RING_VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aUV;
uniform mat4 uProj;
uniform float uCamZ;
uniform float uA;
uniform vec2 uSize;
uniform float uStep;
uniform float uPos;
uniform float uN;
uniform float uBend;
uniform float uDeal[9];
uniform vec4 uStack[9];
uniform float uLift[9];
out vec2 vUV;
out vec2 vLocal;
out float vShade;
flat out int vI;

void main() {
  int i = gl_InstanceID;
  float d = float(i) - uPos;
  d -= uN * floor(d / uN + 0.5);
  float phi = d * uStep;
  // the quad runs a hair past the slide, so the rounded edge can fade out inside it
  float s = (aUV.x - 0.5) * uSize.x * 1.02;
  float t = (aUV.y - 0.5) * (uSize.y + uSize.x * 0.02);

  // on the ring: one side of the polygon (flat), or the same width laid along the circle (bent)
  vec3 c = vec3(sin(phi), 0.0, -cos(phi));
  vec3 tg = vec3(cos(phi), 0.0, sin(phi));
  vec3 flatP = c * uA + tg * s + vec3(0.0, t, 0.0);
  float psi = phi + s / uA;
  vec3 bent = vec3(sin(psi) * uA, t, -cos(psi) * uA);
  vec3 ring = mix(flatP, bent, uBend);
  // a hovered slide comes toward you a little
  ring.xz *= 1.0 - 0.045 * uLift[i];

  // in the pile: flat, small, turned a little, the first on top
  vec4 st = uStack[i];
  float cr = cos(st.z);
  float sr = sin(st.z);
  vec3 pile = vec3(st.x + (s * cr - t * sr) * st.w, st.y + (s * sr + t * cr) * st.w, -uA * 1.04 + (8.0 - float(i)) * 0.0015);

  float k = uDeal[i];
  vec3 p = mix(pile, ring, k);
  // dealt out on an arc: it lifts toward you on the way
  p.z += sin(3.14159265 * k) * 0.22 * uA;

  vUV = vec2(s, t) / uSize + 0.5;
  vLocal = vec2(s, t);
  vShade = mix(1.0, 1.0 - 0.5 * smoothstep(0.3, 1.25, abs(phi)), k) * (1.0 + 0.08 * uLift[i]);
  vI = i;
  gl_Position = uProj * vec4(p - vec3(0.0, 0.0, uCamZ), 1.0);
}
`;

export const RING_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 vUV;
in vec2 vLocal;
in float vShade;
flat in int vI;
uniform sampler2DArray uImg;
uniform vec2 uSize;
uniform float uRadius;
uniform float uZoom[9];
out vec4 o;

float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  float d = sdRound(vLocal, uSize * 0.5, uRadius);
  float aa = max(fwidth(d), 1e-5);
  float a = 1.0 - smoothstep(-aa, aa, d);
  if (a <= 0.0) discard;
  // the picture, pushed in a touch when hovered
  vec2 uv = 0.5 + (vUV - 0.5) * (1.0 - 0.06 * uZoom[vI]);
  vec3 col = texture(uImg, vec3(uv.x, 1.0 - uv.y, float(vI))).rgb;
  // a hairline of light round the edge
  float edge = 1.0 - smoothstep(0.0, aa * 1.6, abs(d + aa * 1.2));
  col = mix(col, vec3(1.0), edge * 0.16);
  col *= vShade;
  o = vec4(col * a, a);
}
`;

export const LENS_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uK;
uniform float uCA;
uniform float uBlur;
uniform vec3 uBg;
uniform float uVig;
uniform float uGrain;
uniform float uTime;
out vec4 o;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// barrel: the further out, the further out it looks (the middle bulges toward you)
vec2 warp(vec2 uv, float k) {
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec2 c = (uv - 0.5) * asp;
  float n2 = dot(asp, asp) * 0.25;
  c *= 1.0 + k * dot(c, c) / n2;
  return c / asp + 0.5;
}
vec4 tap(vec2 uv) {
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  return texture(uScene, uv);
}
vec3 look(vec2 uv, float dx) {
  vec2 sh = vec2(dx, 0.0);
  vec4 r = tap(warp(uv, uK + uCA) + sh);
  vec4 g = tap(warp(uv, uK) + sh);
  vec4 b = tap(warp(uv, uK - uCA) + sh);
  return vec3(r.r + uBg.r * (1.0 - r.a), g.g + uBg.g * (1.0 - g.a), b.b + uBg.b * (1.0 - b.a));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 col;
  if (abs(uBlur) < 0.0004) {
    col = look(uv, 0.0);
  } else {
    col = vec3(0.0);
    for (int k = 0; k < 7; k++) col += look(uv, uBlur * (float(k) / 6.0 - 0.5));
    col /= 7.0;
  }
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec2 c = (uv - 0.5) * asp;
  float r = length(c) / (length(asp) * 0.5);
  col = mix(col, uBg, smoothstep(0.55, 1.15, r) * uVig);
  col += (hash(gl_FragCoord.xy + fract(uTime) * 97.0) - 0.5) * uGrain;
  o = vec4(col, 1.0);
}
`;
