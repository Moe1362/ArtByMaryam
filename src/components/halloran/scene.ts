import {FULLSCREEN_VERT, fullscreenTriangle, linkAsync, uniforms} from '../../lib/glRing';
import {Spring, clamp, easeInOutCubic, lerp} from '../../lib/motion';
import {LENS_FRAG, RING_FRAG, RING_VERT} from './shader';

/**
 * ART By Maryam (adapted from Teo Halloran): the ring of slides and the lens, in raw WebGL2. World units: the ring's sides are 1 from the
 * camera; a slide is one side wide (minus a gap) at 3:2. CSS px for everything the DOM sees.
 */
export const N = 9;
const SIDES = 10;
const STEP = (Math.PI * 2) / SIDES;
const GAP = 0.016;
const A = 1;
export const SW = 2 * A * Math.tan((STEP - GAP) / 2);
export const SH = SW / 1.5;
const RADIUS = 0.0075;
const COLS = 48;
export const LAYER_W = 1152;
export const LAYER_H = 768;

export type Stage = 'load' | 'deal' | 'idle';
export type HoverKind = 'centre' | 'prev' | 'next' | null;
export interface HalloranEvents {
  onStage: (s: Stage) => void;
  /** the preloader's count, 0…100: the pictures arrived and a moment passed since the hero came into view */
  onCount: (pct: number) => void;
  /** the project in the middle changed (dir: +1 next, −1 previous) */
  onIndex: (i: number, dir: number) => void;
  onHover: (kind: HoverKind) => void;
  onOpen: (open: boolean) => void;
  onDrag: (on: boolean) => void;
}

export interface Layout {
  tall: boolean;
  /** focal length, CSS px */
  f: number;
  /** the ring's middle, as a fraction of the height from the top */
  cy: number;
}
export function layout(W: number, H: number): Layout {
  const tall = W / H < 0.8;
  if (tall) return {tall, f: Math.min(W * 1.356, (H * 0.34) / SH), cy: 0.45};
  return {tall, f: Math.min(W * 0.977, (H * 0.66) / SH), cy: 0.468};
}

const wrap = (d: number) => d - N * Math.floor(d / N + 0.5);
const mod = (i: number) => ((Math.round(i) % N) + N) % N;

const UR = ['uProj', 'uCamZ', 'uA', 'uSize', 'uStep', 'uPos', 'uN', 'uBend', 'uDeal', 'uStack', 'uLift', 'uImg', 'uRadius', 'uZoom'];
const UL = ['uScene', 'uRes', 'uK', 'uCA', 'uBlur', 'uBg', 'uVig', 'uGrain', 'uTime'];

export class HalloranScene {
  readonly gl: WebGL2RenderingContext;
  private pr: WebGLProgram | null = null;
  private pl: WebGLProgram | null = null;
  private ur: Record<string, WebGLUniformLocation | null> = {};
  private ul: Record<string, WebGLUniformLocation | null> = {};
  private vao: WebGLVertexArrayObject;
  private count = 0;
  private tri: WebGLVertexArrayObject | null;
  private tex: WebGLTexture;
  private fbo: WebGLFramebuffer;
  private sceneTex: WebGLTexture;
  private depth: WebGLRenderbuffer;
  private fw = 0;
  private fh = 0;
  private scratch = document.createElement('canvas');
  private texDirty = false;
  private loaded = 0;
  /** the intro waits until the hero is really in view */
  private begun = false;
  private count100 = -1;

  W = 1440;
  H = 900;
  private dpr = 1;
  L: Layout = layout(1440, 900);
  stage: Stage = 'load';
  private stageAt = performance.now();
  private loadAt = performance.now();

  // the ring
  pos = 0;
  target = 0;
  private spring = new Spring(0, 46, 13.6);
  vel = 0;
  private drag: {x0: number; y0: number; pos0: number; samples: [number, number][]; moved: number} | null = null;
  // the intro
  private deal = new Float32Array(N);
  private stack = new Float32Array(N * 4);
  // hover
  hover = -1;
  private hoverKind: HoverKind = null;
  private lift = new Float32Array(N);
  private zoom = new Float32Array(N);
  // the lens
  private bend = 0;
  private k = 0.05;
  private ca = 0.0025;
  private blur = 0;
  // open: the camera moves into the middle slide
  private openS = new Spring(0, 70, 17);
  opened = false;
  private bg: [number, number, number] = [0.043, 0.039, 0.035];
  private vig = 0.85;
  private raf = 0;
  private prev = 0;
  private visible = false;
  private dirty = true;
  private time = 0;
  frames = 0;
  draws = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private urls: string[],
    private ev: HalloranEvents,
    private reduced: boolean,
  ) {
    const gl = canvas.getContext('webgl2', {alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance'});
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;

    // one slide: a strip of columns (so it can bend), instanced nine times
    const v: number[] = [];
    for (let c = 0; c <= COLS; c++) {
      const u = c / COLS;
      v.push(u, 0, u, 1);
    }
    this.count = (COLS + 1) * 2;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.tri = fullscreenTriangle(gl);

    // the pictures: a texture array, a dark warm grey until each arrives
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(LAYER_W)) + 1, gl.RGBA8, LAYER_W, LAYER_H, N);
    const blank = new Uint8Array(LAYER_W * LAYER_H * 4);
    for (let i = 0; i < blank.length; i += 4) {
      blank[i] = 30;
      blank[i + 1] = 28;
      blank[i + 2] = 26;
      blank[i + 3] = 255;
    }
    for (let l = 0; l < N; l++) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, l, LAYER_W, LAYER_H, 1, gl.RGBA, gl.UNSIGNED_BYTE, blank);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ani = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ani) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ani.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    this.scratch.width = LAYER_W;
    this.scratch.height = LAYER_H;

    // the ring is drawn into this, then seen through the lens
    this.fbo = gl.createFramebuffer()!;
    this.sceneTex = gl.createTexture()!;
    this.depth = gl.createRenderbuffer()!;

    // the pile the slides are dealt from: the first on top, square; the rest a little askew
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
    for (let i = 0; i < N; i++) {
      const top = i === 0;
      this.stack.set([top ? 0 : rnd() * 0.05, top ? 0 : rnd() * 0.035, top ? 0 : rnd() * 0.16, 0.4], i * 4);
    }
    if (reduced) this.deal.fill(1);
  }

  async init() {
    const gl = this.gl;
    const [pr, pl] = await Promise.all([
      linkAsync(gl, RING_VERT, RING_FRAG, ['aUV'], 'halloran-ring'),
      linkAsync(gl, FULLSCREEN_VERT, LENS_FRAG, ['aPos'], 'halloran-lens'),
    ]);
    this.pr = pr;
    this.pl = pl;
    if (pr) this.ur = uniforms(gl, pr, UR);
    if (pl) this.ul = uniforms(gl, pl, UL);
    if (!pr || !pl) return false;
    this.urls.forEach((url, i) => {
      if (!url) return this.arrived();
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.setLayer(i, img);
        this.arrived();
      };
      img.onerror = () => this.arrived();
      img.src = url;
    });
    this.dirty = true;
    return true;
  }

  private arrived() {
    this.loaded++;
    this.dirty = true;
  }

  /**
   * Fits an artwork into its layer without cropping it: the whole piece in the middle, over a blurred, darkened
   * copy of itself that fills the slide (paintings are rarely 3:2). Mipmaps are rebuilt once per frame.
   */
  private setLayer(i: number, img: HTMLImageElement) {
    const ctx = this.scratch.getContext('2d')!;
    const c = Math.max(LAYER_W / img.naturalWidth, LAYER_H / img.naturalHeight);
    ctx.save();
    ctx.fillStyle = '#0d0c0b';
    ctx.fillRect(0, 0, LAYER_W, LAYER_H);
    ctx.filter = 'blur(28px) brightness(0.42) saturate(0.9)';
    ctx.drawImage(img, (LAYER_W - img.naturalWidth * c * 1.1) / 2, (LAYER_H - img.naturalHeight * c * 1.1) / 2, img.naturalWidth * c * 1.1, img.naturalHeight * c * 1.1);
    ctx.restore();
    ctx.fillStyle = 'rgba(8,7,6,0.25)';
    ctx.fillRect(0, 0, LAYER_W, LAYER_H);
    const s = Math.min((LAYER_W * 0.86) / img.naturalWidth, (LAYER_H * 0.88) / img.naturalHeight);
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 10;
    ctx.drawImage(img, (LAYER_W - w) / 2, (LAYER_H - h) / 2, w, h);
    ctx.shadowColor = 'transparent';
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, LAYER_W, LAYER_H, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.scratch);
    this.texDirty = true;
  }

  resize(w: number, h: number, dpr: number) {
    this.W = w;
    this.H = h;
    this.dpr = Math.min(dpr, 2);
    this.L = layout(w, h);
    const cw = Math.max(1, Math.round(w * this.dpr));
    const ch = Math.max(1, Math.round(h * this.dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    if (cw !== this.fw || ch !== this.fh) {
      const gl = this.gl;
      this.fw = cw;
      this.fh = ch;
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, cw, ch);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    this.dirty = true;
    if (this.visible) this.draw();
  }

  setTheme(dark: boolean) {
    this.bg = dark ? [0.043, 0.039, 0.035] : [0.922, 0.906, 0.875];
    this.vig = dark ? 0.85 : 0.6;
    this.dirty = true;
  }

  setVisible(v: boolean) {
    if (v === this.visible) return;
    this.visible = v;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.prev = 0;
    if (v) {
      this.dirty = true;
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  /** the hero is in view: the count starts, and the intro after it */
  begin() {
    if (this.begun) return;
    this.begun = true;
    this.loadAt = performance.now();
    this.dirty = true;
  }
  /** draw now (a theme change inside a view transition needs the new frame at once) */
  redraw() {
    this.dirty = true;
    this.draw();
  }

  // ── the ring's state ───────────────────────────────────────────────────────────────────────────────────────────
  get index() {
    return mod(this.target);
  }
  /** the slide in the middle right now (while it turns, the nearest) */
  get centre() {
    return mod(this.pos);
  }
  private setTarget(t: number) {
    const before = this.target;
    this.target = t;
    this.spring.target = t;
    this.dirty = true;
    if (mod(t) !== mod(before)) this.ev.onIndex(mod(t), Math.sign(t - before) || 1);
  }
  /** one step (or a few) round the ring */
  step(n: number) {
    if (this.stage !== 'idle' || this.opened) return;
    this.setTarget(this.target + n);
  }
  /** to project i, the short way round */
  go(i: number) {
    if (this.stage !== 'idle') return;
    if (this.opened) this.setOpen(false);
    const d = wrap(i - mod(this.target));
    if (d) this.setTarget(this.target + d);
  }
  setOpen(open: boolean) {
    if (open === this.opened || this.stage !== 'idle') return;
    this.opened = open;
    this.openS.target = open ? 1 : 0;
    if (open) {
      // settle exactly on the slide first
      this.setTarget(Math.round(this.target));
      this.hover = -1;
    }
    this.ev.onOpen(open);
    this.dirty = true;
  }

  // ── the pointer ────────────────────────────────────────────────────────────────────────────────────────────────
  private pitch() {
    return this.L.f * (SW + GAP);
  }
  pointerDown(x: number, y: number) {
    if (this.stage !== 'idle' || this.opened) return;
    this.drag = {x0: x, y0: y, pos0: this.pos, samples: [[x, performance.now()]], moved: 0};
    this.spring.v = 0;
  }
  pointerMove(x: number, y: number) {
    const d = this.drag;
    if (d) {
      const now = performance.now();
      d.moved = Math.max(d.moved, Math.abs(x - d.x0));
      // a drag is sideways: a mostly up-and-down move is someone scrolling past
      if (d.moved > 5 && Math.abs(x - d.x0) > Math.abs(y - d.y0) * 1.2 && !this.dragging) {
        this.dragging = true;
        this.ev.onDrag(true);
        this.setHover(-1);
      }
      d.samples.push([x, now]);
      if (d.samples.length > 8) d.samples.shift();
      if (this.dragging) {
        const p = d.pos0 - (x - d.x0) / this.pitch();
        this.pos = p;
        this.spring.x = p;
        this.dirty = true;
      }
      return;
    }
    this.lastPtr = [x, y];
    if (this.stage !== 'idle') return;
    const hit = this.opened ? -1 : this.pick(x, y);
    this.setHover(hit);
  }
  private lastPtr: [number, number] | null = null;
  /** the browser took the gesture (a vertical swipe on a phone): let go without a click */
  pointerCancel() {
    const d = this.drag;
    this.drag = null;
    if (!d || !this.dragging) return;
    this.dragging = false;
    this.ev.onDrag(false);
    this.setTarget(Math.round(this.pos));
  }
  private dragging = false;
  /** returns what a click there means: open / close / a step / nothing */
  pointerUp(x: number, y: number): 'open' | 'close' | 'step' | 'drag' | null {
    const d = this.drag;
    this.drag = null;
    if (this.opened) {
      this.setOpen(false);
      return 'close';
    }
    if (!d) return null;
    if (this.dragging) {
      this.dragging = false;
      this.ev.onDrag(false);
      const s = d.samples;
      const now = performance.now();
      const old = s.find((p) => now - p[1] < 100) ?? s[s.length - 1];
      const last = s[s.length - 1];
      let vx = last[1] > old[1] ? ((last[0] - old[0]) / (last[1] - old[1])) * 1000 : 0;
      if (now - last[1] > 120) vx = 0;
      const v = -vx / this.pitch();
      let t = Math.round(this.pos + v * 0.2);
      // a deliberate drag always moves at least one
      const base = Math.round(d.pos0);
      if (t === base && Math.abs(x - d.x0) > this.pitch() * 0.08) t = base - Math.sign(x - d.x0);
      t = clamp(t, base - 3, base + 3);
      this.spring.v = v;
      this.setTarget(t);
      return 'drag';
    }
    const hit = this.pick(x, y);
    if (hit < 0) return null;
    const off = Math.round(wrap(hit - this.pos));
    if (off === 0) {
      this.setOpen(true);
      return 'open';
    }
    this.setTarget(this.target + off);
    return 'step';
  }
  pointerLeave() {
    this.lastPtr = null;
    this.setHover(-1);
  }
  private setHover(i: number) {
    const kind: HoverKind = i < 0 ? null : Math.round(wrap(i - this.pos)) === 0 ? 'centre' : wrap(i - this.pos) < 0 ? 'prev' : 'next';
    if (i === this.hover && kind === this.hoverKind) return;
    this.hover = i;
    if (kind !== this.hoverKind) {
      this.hoverKind = kind;
      this.ev.onHover(kind);
    }
    this.dirty = true;
  }

  // ── projection and picking ─────────────────────────────────────────────────────────────────────────────────────
  private camZ() {
    // inside the open slide: near enough that it covers the screen
    // (a phone fits its width instead, and keeps room under it for the words)
    const L = this.L;
    const dist = L.tall ? ((L.f * SW) / this.W) * 0.94 : Math.min((L.f * SW) / this.W, (L.f * SH) / this.H) * 0.985;
    return (dist - A) * this.openS.x;
  }
  private cy() {
    return lerp(this.L.cy, this.L.tall ? 0.34 : 0.5, this.openS.x);
  }
  private proj() {
    const {f} = this.L;
    const sx = f / (this.W / 2);
    const sy = f / (this.H / 2);
    const oy = 1 - 2 * this.cy();
    const n = 0.02;
    const fa = 8;
    return new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, -oy, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0]);
  }
  /** a world point to CSS px (through the camera, before the lens) */
  private project(x: number, y: number, z: number): [number, number] | null {
    const zc = z - this.camZ();
    if (zc > -0.01) return null;
    const {f} = this.L;
    return [this.W / 2 + (f * x) / -zc, this.cy() * this.H - (f * y) / -zc];
  }
  /** where the lens shows what is at output pixel (x, y): the inverse of nothing, the lens maps output → scene */
  private throughLens(x: number, y: number): [number, number] {
    const asp = this.W / this.H;
    const cx = (x / this.W - 0.5) * asp;
    const cyy = 0.5 - y / this.H;
    const n2 = (asp * asp + 1) * 0.25;
    const m = 1 + (this.k * (cx * cx + cyy * cyy)) / n2;
    return [(cx * m) / asp * this.W + this.W / 2, this.H / 2 - cyy * m * this.H];
  }
  /** the slide under CSS px (x, y), or −1 */
  pick(x: number, y: number) {
    if (this.stage !== 'idle') return -1;
    const [px, py] = this.throughLens(x, y);
    let best = -1;
    let bestD = 9;
    for (let i = 0; i < N; i++) {
      const d = wrap(i - this.pos);
      if (Math.abs(d) > 2.2) continue;
      const phi = d * STEP;
      const c = [Math.sin(phi), -Math.cos(phi)];
      const tg = [Math.cos(phi), Math.sin(phi)];
      const k = 1 - 0.045 * this.lift[i];
      const corner = (s: number, t: number) => this.project((c[0] * A + tg[0] * s) * k, t, (c[1] * A + tg[1] * s) * k);
      const q = [corner(-SW / 2, -SH / 2), corner(SW / 2, -SH / 2), corner(SW / 2, SH / 2), corner(-SW / 2, SH / 2)];
      if (q.some((p) => !p)) continue;
      let inside = true;
      for (let e = 0; e < 4 && inside; e++) {
        const a = q[e]!;
        const b = q[(e + 1) % 4]!;
        if ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]) > 0) inside = false;
      }
      if (inside && Math.abs(d) < bestD) {
        best = i;
        bestD = Math.abs(d);
      }
    }
    return best;
  }
  /** the middle slide's box on screen, CSS px (for the DOM: the pile's frame, the title's place) */
  centreBox(scale = 1): [number, number, number, number] {
    const {f} = this.L;
    const w = f * SW * scale;
    const h = f * SH * scale;
    const cx = this.W / 2;
    const cy = this.L.cy * this.H;
    return [cx - w / 2, cy - h / 2, w, h];
  }

  // ── the loop ───────────────────────────────────────────────────────────────────────────────────────────────────
  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = this.prev ? Math.min(0.05, (now - this.prev) / 1000) : 1 / 60;
    this.prev = now;
    this.time += dt;
    if (!this.pr || !this.pl) return;
    this.frames++;
    let moving = false;

    // the intro: wait for the pictures (and a moment), deal them out round the ring
    if (this.stage === 'load') {
      moving = true;
      const pct = this.begun ? Math.floor(100 * Math.min(this.loaded / Math.max(1, this.urls.length), (now - this.loadAt) / 1350)) : 0;
      if (pct !== this.count100) {
        this.count100 = pct;
        this.ev.onCount(pct);
      }
      if (this.begun && this.loaded >= this.urls.length && now - this.loadAt > 1350) {
        if (this.reduced) {
          this.setStage('idle');
        } else this.setStage('deal');
      }
    }
    let pulse = 0;
    if (this.stage === 'deal') {
      moving = true;
      const t = (now - this.stageAt) / 1000;
      const order = [0, 1, 8, 2, 7, 3, 6, 4, 5];
      let done = true;
      order.forEach((i, rank) => {
        const k = clamp((t - (rank ? 0.32 + rank * 0.07 : 0)) / (rank ? 1.0 : 1.1));
        this.deal[i] = easeInOutCubic(k);
        if (k < 1) done = false;
      });
      pulse = Math.sin(Math.PI * clamp((t - 0.15) / 1.6));
      if (done) this.setStage('idle');
    }

    // the ring: a spring to the target, unless held
    if (!this.dragging) {
      const before = this.pos;
      this.pos = this.spring.step(dt);
      this.vel = this.spring.v;
      if (Math.abs(this.pos - this.target) < 0.0005 && Math.abs(this.vel) < 0.002) {
        const was = this.pos !== this.target;
        this.pos = this.target;
        this.spring.x = this.target;
        this.spring.v = 0;
        this.vel = 0;
        // the ring stopped under a still pointer: what is under it now
        if (was && this.lastPtr && !this.opened) this.setHover(this.pick(...this.lastPtr));
      }
      if (this.pos !== before) moving = true;
    } else {
      const s = this.drag?.samples ?? [];
      if (s.length > 1) {
        const a = s[0];
        const b = s[s.length - 1];
        this.vel = b[1] > a[1] ? -((b[0] - a[0]) / (b[1] - a[1])) * 1000 / this.pitch() : 0;
        if (performance.now() - b[1] > 90) this.vel = 0;
      }
      moving = true;
    }
    // keep the numbers small (the ring has no end)
    if (Math.abs(this.target) > N * 50 && Math.abs(this.vel) < 0.001 && !this.drag) {
      const shift = N * Math.round(this.target / N);
      this.target -= shift;
      this.pos -= shift;
      this.spring.x -= shift;
      this.spring.target = this.target;
    }

    // the lens follows the speed: the slides bend, the middle bulges, the colours split, it smears
    const sp = Math.abs(this.vel);
    const open = this.openS.step(dt);
    const calm = 1 - open;
    const ease = 1 - Math.exp(-dt * 14);
    const bendT = Math.min(1, sp * 0.6 + pulse * 0.8) * calm;
    const kT = (0.05 + Math.min(0.42, sp * 0.22 + pulse * 0.3)) * calm;
    const caT = (0.0025 + Math.min(0.02, sp * 0.008 + pulse * 0.012)) * calm;
    const blurT = this.reduced ? 0 : clamp(this.vel * 0.011, -0.03, 0.03) * calm;
    this.bend += (bendT - this.bend) * ease;
    this.k += (kT - this.k) * ease;
    this.ca += (caT - this.ca) * ease;
    this.blur += (blurT - this.blur) * ease;
    if (Math.abs(open - this.openS.target) > 0.0005 || Math.abs(this.openS.v) > 0.001) moving = true;
    if (Math.abs(this.bend - bendT) + Math.abs(this.k - kT) * 0.1 + Math.abs(this.blur - blurT) > 0.0004) moving = true;

    // hover: the slide under the pointer comes forward (a side one) or its picture pushes in (the middle one)
    const hk = 1 - Math.exp(-dt * 10);
    for (let i = 0; i < N; i++) {
      const centre = Math.round(wrap(i - this.pos)) === 0;
      const lt = i === this.hover && !centre ? 1 : 0;
      const zt = i === this.hover && centre ? 1 : 0;
      const nl = this.lift[i] + (lt - this.lift[i]) * hk;
      const nz = this.zoom[i] + (zt - this.zoom[i]) * hk;
      if (Math.abs(nl - this.lift[i]) + Math.abs(nz - this.zoom[i]) > 0.0002) moving = true;
      this.lift[i] = nl;
      this.zoom[i] = nz;
    }

    if (moving || this.dirty || this.texDirty) {
      this.dirty = false;
      this.draw();
    }
  };

  private setStage(s: Stage) {
    this.stage = s;
    this.stageAt = performance.now();
    this.ev.onStage(s);
    if (s === 'idle') this.deal.fill(1);
    this.dirty = true;
  }

  private draw() {
    const {gl, pr, pl, ur, ul} = this;
    if (!pr || !pl || gl.isContextLost()) return;
    this.draws++;
    // the ring, into the texture
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.fw, this.fh);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(pr);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    if (this.texDirty) {
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      this.texDirty = false;
    }
    gl.uniform1i(ur.uImg, 0);
    gl.uniformMatrix4fv(ur.uProj, false, this.proj());
    gl.uniform1f(ur.uCamZ, this.camZ());
    gl.uniform1f(ur.uA, A);
    gl.uniform2f(ur.uSize, SW, SH);
    gl.uniform1f(ur.uStep, STEP);
    gl.uniform1f(ur.uPos, this.pos);
    gl.uniform1f(ur.uN, N);
    gl.uniform1f(ur.uBend, this.bend);
    gl.uniform1fv(ur.uDeal, this.deal);
    gl.uniform4fv(ur.uStack, this.stack);
    gl.uniform1fv(ur.uLift, this.lift);
    gl.uniform1fv(ur.uZoom, this.zoom);
    gl.uniform1f(ur.uRadius, RADIUS);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.count, N);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    // the lens, onto the canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(pl);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.uniform1i(ul.uScene, 1);
    gl.uniform2f(ul.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(ul.uK, this.k);
    gl.uniform1f(ul.uCA, this.ca);
    gl.uniform1f(ul.uBlur, this.blur);
    gl.uniform3f(ul.uBg, ...this.bg);
    gl.uniform1f(ul.uVig, this.vig * (1 - this.openS.x * 0.8));
    gl.uniform1f(ul.uGrain, 0.035);
    gl.uniform1f(ul.uTime, this.time);
    gl.bindVertexArray(this.tri);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    const gl = this.gl;
    gl.deleteTexture(this.tex);
    gl.deleteTexture(this.sceneTex);
    gl.deleteRenderbuffer(this.depth);
    gl.deleteFramebuffer(this.fbo);
    if (this.pr) gl.deleteProgram(this.pr);
    if (this.pl) gl.deleteProgram(this.pl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
