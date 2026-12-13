import {useEffect, useId, useMemo, useRef, useState, type CSSProperties} from 'react';
import {flushSync} from 'react-dom';
import {ARTWORKS, full} from '../../data/artworks';
const ARTWORKS_COUNT = ARTWORKS.length;
import {SITE} from '../../data/site';
import {prefersReducedMotion, watchVisible} from '../../lib/useNear';
import {PROJECTS, SLOT} from './projects';
import {HalloranScene, N, SH, SW, layout, type HoverKind, type Stage} from './scene';
import './halloran.css';

const EMAIL = SITE.email;
const MENU: [string, number | null, string][] = [
  ['Collection', ARTWORKS_COUNT, 'collection'],
  ['About', null, 'about'],
  ['Commissions', null, 'commissions'],
  ['Contact', null, 'contact'],
];
const pad = (n: number) => String(n).padStart(2, '0');


/** the ring seen from above: ten sides, the front one lit; it turns with the work */
function Mark({turn}: {turn: number}) {
  const pts = Array.from({length: 10}, (_, k) => {
    const a = ((k + 0.5) / 10) * Math.PI * 2;
    return [Math.sin(a) * 9, -Math.cos(a) * 9];
  });
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('') + 'Z';
  return (
    <svg viewBox="-12 -12 24 24" aria-hidden="true">
      <g style={{transform: `rotate(${-turn * 36}deg)`}} className="ha-mark-ring">
        <path d={d} />
      </g>
      <path className="ha-mark-front" d={`M${(-Math.sin(Math.PI / 10) * 9).toFixed(2)} ${(Math.cos(Math.PI / 10) * 9).toFixed(2)}L${(Math.sin(Math.PI / 10) * 9).toFixed(2)} ${(Math.cos(Math.PI / 10) * 9).toFixed(2)}`} />
    </svg>
  );
}

/** a moon that becomes the sun: the bite slides off, the rays come out */
function ThemeIcon({dark}: {dark: boolean}) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="-12 -12 24 24" aria-hidden="true" data-dark={dark || undefined} className="ha-theme-ico">
      <mask id={`m${id}`}>
        <rect x="-12" y="-12" width="24" height="24" fill="#fff" />
        <circle className="ha-bite" cx="5" cy="-4" r="6.2" fill="#000" />
      </mask>
      <circle className="ha-disc" r="6" mask={`url(#m${id})`} />
      <g className="ha-rays">
        {Array.from({length: 8}, (_, k) => (
          <line key={k} x1="0" y1="-8.6" x2="0" y2="-10.6" transform={`rotate(${k * 45})`} />
        ))}
      </g>
    </svg>
  );
}

interface Word {
  i: number;
  key: number;
  dir: number;
  out: boolean;
}

interface Props {
  /** scroll the page to one of its sections */
  onNav?: (id: string) => void;
  /** ask about the artwork on the ring */
  onEnquire?: (title: string) => void;
}

export default function Halloran({onNav, onEnquire}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLButtonElement>(null);
  const sceneRef = useRef<HalloranScene | null>(null);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const urls = useMemo(() => PROJECTS.map((p) => full(SLOT(p.slot))), []);

  const [gl, setGl] = useState(true);
  const [stage, setStage] = useState<Stage>('load');
  const [count, setCount] = useState(0);
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [turn, setTurn] = useState(0);
  const [hover, setHover] = useState<HoverKind>(null);
  const [drag, setDrag] = useState(false);
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(true);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [words, setWords] = useState<Word[]>([]);
  const [tip, setTip] = useState(-1);
  const wordKey = useRef(0);
  const menuRef = useRef(menu);
  menuRef.current = menu;

  // the section's own label follows the theme
  useEffect(() => {
    const sec = rootRef.current?.closest<HTMLElement>('.sec');
    if (!sec) return;
    const was = sec.dataset.tone;
    sec.dataset.tone = dark ? 'dark' : 'light';
    return () => {
      if (was) sec.dataset.tone = was;
    };
  }, [dark]);

  // the title rolls: the old word leaves the way the ring turned, the new one arrives from the other side
  const reveal = (i: number, d: number) =>
    setWords((ws) => {
      if (ws.length && ws[ws.length - 1].i === i && !ws[ws.length - 1].out) return ws;
      const key = ++wordKey.current;
      return [...ws.filter((w) => !w.out).map((w) => ({...w, out: true, dir: d})), {i, key, dir: d, out: false}].slice(-3);
    });
  useEffect(() => {
    if (!words.some((w) => w.out)) return;
    const t = setTimeout(() => setWords((ws) => ws.filter((w) => !w.out)), 900);
    return () => clearTimeout(t);
  }, [words]);

  useEffect(() => {
    const root = rootRef.current!;
    const canvas = canvasRef.current!;
    const box = () => {
      const r = root.getBoundingClientRect();
      const L = layout(r.width, r.height);
      const w = L.f * SW;
      const h = L.f * SH;
      root.style.setProperty('--bx', `${(r.width / 2 - w / 2).toFixed(1)}px`);
      root.style.setProperty('--by', `${(L.cy * r.height - h / 2).toFixed(1)}px`);
      root.style.setProperty('--bw', `${w.toFixed(1)}px`);
      root.style.setProperty('--bh', `${h.toFixed(1)}px`);
      return r;
    };
    let shown = false;
    const firstReveal = () => {
      if (shown) return;
      shown = true;
      reveal(sceneRef.current?.index ?? 0, 1);
    };
    let scene: HalloranScene;
    let revealT = 0;
    try {
      scene = new HalloranScene(
        canvas,
        urls,
        {
          onStage: (s) => {
            setStage(s);
            if (s === 'deal') revealT = window.setTimeout(firstReveal, 1150);
            if (s === 'idle') firstReveal();
          },
          onCount: setCount,
          onIndex: (i, d) => {
            setIndex(i);
            setDir(d);
            setTurn((t) => t + d);
            if (shown) reveal(i, d);
          },
          onHover: setHover,
          onOpen: setOpen,
          onDrag: setDrag,
        },
        reduced,
      );
    } catch {
      setGl(false);
      setStage('idle');
      box();
      firstReveal();
      const ro = new ResizeObserver(box);
      ro.observe(root);
      return () => ro.disconnect();
    }
    sceneRef.current = scene;

    const size = () => {
      const r = box();
      scene.resize(r.width, r.height, window.devicePixelRatio || 1);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(root);

    let unwatch = () => {};
    let alive = true;
    // the count (and the deal after it) starts once the hero is really on screen
    const io = new IntersectionObserver(([e]) => e.intersectionRatio >= 0.6 && scene.begin(), {threshold: [0, 0.6, 1]});
    scene.init().then((ok) => {
      if (!alive) return;
      if (!ok) {
        setGl(false);
        setStage('idle');
        firstReveal();
        return;
      }
      unwatch = watchVisible(root, (v) => scene.setVisible(v), 0.01);
      io.observe(root);
    });

    // ── the pointer ──────────────────────────────────────────────────────────
    let down: number | null = null;
    const local = (e: PointerEvent): [number, number] => {
      const r = root.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const ui = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('a, button, .ha-nav, .ha-menu, .ha-foot, .ha-d-close');
    const onMove = (e: PointerEvent) => {
      const [x, y] = local(e);
      const c = cursorRef.current;
      if (c) c.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      const over = ui(e.target) && down === null;
      root.toggleAttribute('data-ui', over);
      if (over && down === null) return scene.pointerLeave();
      scene.pointerMove(x, y);
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || ui(e.target)) return;
      if (menuRef.current) {
        setMenu(false);
        return;
      }
      const [x, y] = local(e);
      down = e.pointerId;
      scene.pointerDown(x, y);
      root.focus({preventScroll: true});
      if (e.pointerType === 'mouse') {
        e.preventDefault();
        try {
          root.setPointerCapture(e.pointerId);
        } catch {
          /* gone already */
        }
      }
    };
    const onUp = (e: PointerEvent) => {
      if (down === null || e.pointerId !== down) return;
      down = null;
      const [x, y] = local(e);
      scene.pointerUp(x, y);
    };
    const onCancel = (e: PointerEvent) => {
      if (down === null || e.pointerId !== down) return;
      down = null;
      scene.pointerCancel();
    };
    const onLeave = () => scene.pointerLeave();

    // a sideways wheel (a trackpad swipe, or Shift + wheel) turns the ring one slide; an up-down one is the page's
    let acc = 0;
    let lock = false;
    let lockAt = 0;
    let quiet = 0;
    const onWheel = (e: WheelEvent) => {
      const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
      if (Math.abs(dx) <= Math.abs(e.shiftKey ? 0 : e.deltaY)) return;
      e.preventDefault();
      clearTimeout(quiet);
      quiet = window.setTimeout(() => {
        lock = false;
        acc = 0;
      }, 170);
      if (lock && performance.now() - lockAt < 900) return;
      acc += dx;
      if (Math.abs(acc) > 28) {
        scene.step(Math.sign(acc));
        lock = true;
        lockAt = performance.now();
        acc = 0;
      }
    };

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('wheel', onWheel, {passive: false});
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);

    return () => {
      alive = false;
      clearTimeout(revealT);
      clearTimeout(quiet);
      ro.disconnect();
      io.disconnect();
      unwatch();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [urls, reduced]);

  // without WebGL the ticks and keys still change the picture
  const go = (i: number) => {
    const s = sceneRef.current;
    if (s) return s.go(i);
    const m = ((i % N) + N) % N;
    if (m === index) return;
    const d = ((m - index + N + N / 2) % N) - N / 2 < 0 ? -1 : 1;
    setIndex(m);
    setDir(d);
    setTurn((t) => t + d);
    reveal(m, d);
  };
  const step = (n: number) => {
    const s = sceneRef.current;
    if (s) return s.step(n);
    go(index + n);
  };
  const setOpenTo = (v: boolean) => {
    const s = sceneRef.current;
    if (s) s.setOpen(v);
    else setOpen(v);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (menu) setMenu(false);
      else if (open) setOpenTo(false);
      else return;
    } else if (e.target !== e.currentTarget) return;
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Enter' || e.key === ' ') setOpenTo(!open);
    else if (e.key === 'Home') go(0);
    else return;
    e.preventDefault();
  };

  // the theme: a circle of the other one opens from the switch
  const toggleTheme = () => {
    const next = !dark;
    const apply = () => {
      flushSync(() => setDark(next));
      sceneRef.current?.setTheme(next);
      sceneRef.current?.redraw();
    };
    const doc = document as Document & {startViewTransition?: (cb: () => void) => {ready: Promise<void>; finished: Promise<void>}};
    const root = rootRef.current;
    const btn = themeRef.current;
    if (!doc.startViewTransition || reduced || !root || !btn) return apply();
    const b = btn.getBoundingClientRect();
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty('view-transition-name', 'ha-theme');
    const t = doc.startViewTransition(apply);
    t.ready
      .then(() =>
        document.documentElement.animate(
          {clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`]},
          {duration: 760, easing: 'cubic-bezier(0.65, 0, 0.2, 1)', pseudoElement: '::view-transition-new(ha-theme)'},
        ),
      )
      .catch(() => {});
    t.finished.finally(() => root.style.removeProperty('view-transition-name'));
  };

  const copy = () => {
    navigator.clipboard?.writeText(EMAIL).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      },
      () => {},
    );
  };

  // the ticks: click one, or drag along them to scrub
  const scrub = useRef<number | null>(null);
  const tickAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(N - 1, Math.floor(((e.clientX - r.left) / r.width) * N)));
  };
  const onTickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    scrub.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    go(tickAt(e));
  };
  const onTickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const i = tickAt(e);
    setTip(i);
    if (scrub.current === e.pointerId) go(i);
  };
  const onTickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scrub.current === e.pointerId) scrub.current = null;
  };

  const p = PROJECTS[index];
  const cursor = open ? 'close' : drag ? 'drag' : hover;
  // (the last word stays while the ring fades out)
  const lastWord = useRef('');
  const cursorWord = cursor === 'close' ? 'Close' : cursor === 'drag' ? 'Drag' : cursor === 'centre' ? 'Open' : cursor === 'prev' ? 'Prev' : cursor === 'next' ? 'Next' : lastWord.current;
  lastWord.current = cursorWord;
  const letters = (s: string) =>
    s.split('').map((ch, k) => (
      <span key={k} className="ha-ch" style={{'--k': k} as CSSProperties}>
        {ch === ' ' ? ' ' : ch}
      </span>
    ));

  return (
    <div
      className="ha-root"
      ref={rootRef}
      tabIndex={0}
      onKeyDown={onKey}
      aria-label="Maryam's work: nine artworks round a ring. Drag or swipe sideways to turn it, click a side picture to bring it round, click the middle one (or press Enter) to open it; arrow keys turn it, Escape closes."
      data-stage={stage}
      data-theme={dark ? 'dark' : 'light'}
      data-cursor={cursor ?? undefined}
      data-drag={drag ? '' : undefined}
      data-open={open ? '' : undefined}
      data-menu={menu ? '' : undefined}
      data-gl={gl ? 'on' : 'off'}
      data-titled={words.length ? '' : undefined}
      style={{'--dir': dir, '--p': (index + 1) / N} as CSSProperties}
    >
      <h1 className="ha-sr">ART By Maryam: original artworks in Persian calligraphy, ink and gold</h1>
      <canvas className="ha-canvas" ref={canvasRef} aria-hidden="true" />
      {!gl && (
        <div className="ha-fallback" aria-hidden="true">
          {urls[index] ? <img src={urls[index]} alt="" /> : null}
        </div>
      )}

      {/* the preloader: brackets round the pile, the count under it */}
      <div className="ha-frame" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <span className="ha-frame-who">ART By Maryam — original works</span>
        <span className="ha-frame-count">{String(count).padStart(3, '0')}</span>
      </div>

      <header className="ha-nav">
        <a href="#halloran" className="ha-box ha-logo" onClick={(e) => e.preventDefault()} aria-label="ART By Maryam, home">
          <Mark turn={turn} />
          <span>ART <em className="ha-by">By</em> Maryam</span>
        </a>
        <div className="ha-box ha-label" aria-hidden="true">
          <span className="ha-label-roll" key={index}>
            <b>{p.title}</b>
            <span>
              {pad(index + 1)}/{pad(N)}
            </span>
          </span>
          <i className="ha-progress" />
        </div>
        <div className="ha-box ha-tools">
          <button type="button" ref={themeRef} className="ha-tool" onClick={toggleTheme} aria-label={dark ? 'Switch to the light theme' : 'Switch to the dark theme'}>
            <ThemeIcon dark={dark} />
          </button>
          <button type="button" className="ha-tool ha-burger" aria-expanded={menu} aria-controls="ha-menu" aria-label={menu ? 'Close the menu' : 'Open the menu'} onClick={() => setMenu((m) => !m)}>
            <i />
            <i />
          </button>
        </div>
      </header>

      <div id="ha-menu" className="ha-menu" aria-hidden={!menu}>
        <div className="ha-m-top">
          <span className="ha-m-slots">
            <i aria-hidden="true" />Commissions open
          </span>
          <a href="#contact" onClick={(e) => { e.preventDefault(); setMenu(false); onNav?.('contact'); }} tabIndex={menu ? 0 : -1}>
            Start a commission
          </a>
        </div>
        <nav className="ha-m-links" aria-label="Main">
          {MENU.map(([m, n, id], k) => (
            <a key={m} href={`#${id}`} onClick={(e) => { e.preventDefault(); setMenu(false); onNav?.(id); }} tabIndex={menu ? 0 : -1} style={{'--k': k} as CSSProperties}>
              <span>{m}</span>
              {n ? <sup>{n}</sup> : null}
              <em aria-hidden="true">→</em>
            </a>
          ))}
        </nav>
        <div className="ha-m-foot">
          <div className="ha-m-row">
            <span className="ha-m-social">
              <a href={SITE.instagram} target="_blank" rel="noreferrer" tabIndex={menu ? 0 : -1}>
                Instagram
              </a>
            </span>
            <span className="ha-m-time">{SITE.studio}</span>
          </div>
          <button type="button" className="ha-m-mail" onClick={copy} tabIndex={menu ? 0 : -1} data-copied={copied || undefined}>
            <span className="ha-m-addr">{EMAIL}</span>
            <span className="ha-m-copied" aria-live="polite">
              {copied ? 'Copied to the clipboard' : 'Click to copy'}
            </span>
          </button>
        </div>
      </div>

      <div className="ha-foot">
        <div
          className="ha-ticks"
          onPointerDown={onTickDown}
          onPointerMove={onTickMove}
          onPointerUp={onTickUp}
          onPointerCancel={onTickUp}
          onPointerLeave={() => setTip(-1)}
          style={{'--i': index} as CSSProperties}
        >
          {PROJECTS.map((q, k) => (
            <button key={q.slot} type="button" className="ha-tick" data-on={k === index || undefined} aria-label={`${k + 1}. ${q.title}`} aria-current={k === index || undefined} onClick={() => go(k)} onFocus={() => setTip(k)} onBlur={() => setTip(-1)}>
              <span className="ha-tip" data-show={tip === k || undefined}>
                {pad(k + 1)} {q.title}
              </span>
            </button>
          ))}
          <i className="ha-head" aria-hidden="true" />
        </div>
        <h2 className="ha-title" aria-label={p.title}>
          {words.map((w) => (
            <span key={w.key} className="ha-word" data-out={w.out || undefined} style={{'--dir': w.dir} as CSSProperties} aria-hidden="true">
              {letters(PROJECTS[w.i].title)}
            </span>
          ))}
        </h2>
        <p className="ha-sub">
          <span key={index} className="ha-sub-what">
            {p.client}{p.year ? `, ${p.year}` : ''}
          </span>
          <button type="button" className="ha-view" onClick={() => setOpenTo(true)}>
            View artwork
          </button>
        </p>
      </div>

      <section className="ha-detail" aria-hidden={!open} aria-label={`${p.title}, ${p.client}`}>
        <div className="ha-d-body" key={`${index}-${open}`}>
          <p className="ha-d-no">
            {pad(index + 1)} / {pad(N)} · {p.kind}
          </p>
          <h3 className="ha-d-title" style={{'--len': p.title.length} as CSSProperties}>
            {letters(p.title)}
          </h3>
          <p className="ha-d-blurb">{p.blurb}</p>
          <dl className="ha-d-meta">
            <div>
              <dt>Medium</dt>
              <dd>{p.client}</dd>
            </div>
            <div>
              <dt>Edition</dt>
              <dd>{p.role}</dd>
            </div>
            <div>
              <dt>Year</dt>
              <dd>{p.year ?? '—'}</dd>
            </div>
          </dl>
          <button type="button" className="ha-d-enquire" onClick={() => onEnquire?.(p.title)} tabIndex={open ? 0 : -1}>
            Enquire about this work <em aria-hidden="true">→</em>
          </button>
        </div>
        <button type="button" className="ha-d-close" onClick={() => setOpenTo(false)} tabIndex={open ? 0 : -1}>
          Close <kbd>Esc</kbd>
        </button>
      </section>

      <div className="ha-cursor" ref={cursorRef} aria-hidden="true">
        <span className="ha-ring">
          <span>{cursorWord}</span>
        </span>
      </div>
      <p className="ha-sr" aria-live="polite">
        {stage === 'idle' ? `${p.title}, ${index + 1} of ${N}${open ? ', open' : ''}` : ''}
      </p>
    </div>
  );
}
