import {useEffect, useMemo, useRef, useState} from 'react';
import Lenis from 'lenis';
import {ARTWORKS, ROOMS, SERIES, full, type Artwork, type Series} from './data/artworks';
import {BIO, SITE, STEPS} from './data/site';
import {Art, meta} from './components/Frame';
import {Lightbox} from './components/Lightbox';
import Halloran from './components/halloran/Halloran';
import {useReveal} from './lib/reveal';
import type {ComponentType} from 'react';
import GridWarpJs from './components/GridWarp';
import MarbleBackdropJs from './components/MarbleScroll/MarbleBackdrop';

/* The canvas components are plain JSX; give them loose prop types here. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = ComponentType<any>;
const GridWarp = GridWarpJs as unknown as Loose;
const MarbleBackdrop = MarbleBackdropJs as unknown as Loose;

/* Paintings that tear and melt into one another behind the page. */
const BACKDROP = ['persepolis-bull', 'golden-sphere', 'homa', 'eshgh-blossoms', 'giza', 'parthenon'].map((id) => full(id));


const NAV = [
  ['collection', 'Collection'],
  ['about', 'About'],
  ['on-the-wall', 'On the wall'],
  ['commissions', 'Commissions'],
  ['contact', 'Contact'],
] as const;

const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function App() {
  const [filter, setFilter] = useState<Series | 'All'>('All');
  const [open, setOpen] = useState<{list: Artwork[]; i: number} | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [enquiry, setEnquiry] = useState('');
  const lenis = useRef<Lenis | null>(null);
  const heroRef = useRef<HTMLElement>(null);

  useReveal();

  useEffect(() => {
    if (reduced) return;
    const l = new Lenis({lerp: 0.1, smoothWheel: true});
    lenis.current = l;
    let raf = 0;
    const loop = (t: number) => { l.raf(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); l.destroy(); };
  }, []);

  useEffect(() => {
    if (open) lenis.current?.stop(); else lenis.current?.start();
  }, [open]);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > window.innerHeight * 0.85);
    on();
    window.addEventListener('scroll', on, {passive: true});
    return () => window.removeEventListener('scroll', on);
  }, []);

  const go = (id: string) => {
    setMenu(false);
    const el = document.getElementById(id);
    if (!el) return;
    if (lenis.current) lenis.current.scrollTo(el, {offset: -64});
    else el.scrollIntoView({behavior: reduced ? 'auto' : 'smooth'});
  };

  const shown = useMemo(() => ARTWORKS.filter((a) => filter === 'All' || a.series === filter), [filter]);

  const enquire = (a: Artwork) => {
    setOpen(null);
    setEnquiry(a.title);
    setTimeout(() => go('contact'), 60);
  };

  return (
    <>
      <MarbleBackdrop images={BACKDROP} startRef={heroRef} />
      <header className={`top ${scrolled ? 'top--solid' : ''} ${menu ? 'top--open' : ''}`}>
        <div className="wrap top__row">
          <a href="#top" className="logo" onClick={(e) => { e.preventDefault(); go('top'); }}>
            <span className="logo__art">ART</span> <span className="logo__by">By</span> Maryam
          </a>
          <nav className="top__nav" aria-label="Main">
            {NAV.map(([id, label]) => (
              <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); go(id); }}>{label}</a>
            ))}
          </nav>
          <button className="top__burger" aria-expanded={menu} aria-label="Menu" onClick={() => setMenu(!menu)}>
            <span /><span />
          </button>
        </div>
      </header>

      <main id="top">
        {/* HERO: the ring of works behind a lens */}
        <section ref={heroRef} className="hero-ring" aria-label="ART By Maryam">
          <Halloran onNav={go} onEnquire={(t) => { setEnquiry(t); go('contact'); }} />
        </section>


        <div className="marquee" aria-hidden>
          <div className="marquee__row">
            {[0, 1].map((k) => (
              <span key={k}>
                {SERIES.map((x) => <span key={x}>{x}<i /></span>)}
                <span>Ink<i /></span><span>Gold leaf<i /></span><span>Persian verse<i /></span>
              </span>
            ))}
          </div>
        </div>

        {/* COLLECTION */}
        <section id="collection" className="band collection">
          <div className="wrap">
            <div className="head" data-reveal>
              <div>
                <p className="tag">01 — Collection</p>
                <h2>The collection</h2>
                <p className="sub">{ARTWORKS.length} works across three series. Select any piece to see it larger.</p>
              </div>
              <div className="filters" role="toolbar" aria-label="Filter by series">
                {(['All', ...SERIES] as const).map((s) => (
                  <button key={s} className={`chip ${filter === s ? 'chip--on' : ''}`} aria-pressed={filter === s} onClick={() => setFilter(s)}>{s}</button>
                ))}
              </div>
            </div>
            <div className="gallery">
              {shown.map((a, i) => (
                <article key={a.id} className="card" style={{animationDelay: `${Math.min(i, 8) * 40}ms`}}>
                  <button className="card__btn" onClick={() => setOpen({list: shown, i})} aria-label={`Open ${a.title}`}>
                    <Art a={a} />
                  </button>
                  <div className="card__meta">
                    <span className="card__no">{String(ARTWORKS.indexOf(a) + 1).padStart(2, '0')} / {ARTWORKS.length}</span>
                    <h3>{a.title}{a.persian && <span className="fa" lang="fa">{a.persian}</span>}</h3>
                    <p>{meta(a)}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ABOUT */}
        <section id="about" className="band about">
          <div className="wrap about__grid">
            <figure className="about__portrait" data-reveal>
              <div className="about__photo"><img src={`${import.meta.env.BASE_URL}art/maryam.jpg`} alt="Portrait of Maryam Abbasi, the artist" loading="lazy" /></div>
              <figcaption><span>Maryam Abbasi</span><span>Painter &amp; calligraphy artist</span></figcaption>
            </figure>
            <div className="about__text" data-reveal>
              <p className="tag">02 — About me</p>
              <h2>Maryam Abbasi</h2>
              <p className="about__lead">{BIO.lead}</p>
              {BIO.body.map((p, i) => <p key={i}>{p}</p>)}
              <dl className="about__facts">
                {BIO.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
              <p className="about__sign" aria-hidden>Maryam Abbasi</p>
              <p className="fine">Sample text, written from the paintings. Replace it with Maryam’s own words.</p>
            </div>
          </div>
        </section>

        {/* ON THE WALL */}
        <section id="on-the-wall" className="band rooms">
          <div className="wrap">
            <div className="head" data-reveal>
              <div>
                <p className="tag">03 — In the home</p>
                <h2>On the wall</h2>
                <p className="sub">Large canvases are made to anchor a room. See how a piece could live in your space.</p>
              </div>
            </div>
            <div className="rooms__grid">
              {ROOMS.map((r) => (
                <figure key={r.id} data-reveal>
                  <img src={full(r.id)} alt={r.caption} loading="lazy" style={{aspectRatio: `${r.w} / ${r.h}`}} />
                  <figcaption>{r.caption}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* COMMISSIONS */}
        <section id="commissions" className="band commissions">
          <div className="wrap">
            <div className="head" data-reveal>
              <div>
                <p className="tag">04 — Commissions</p>
                <h2>A piece made for one wall, and one story.</h2>
                <p className="sub sub--night">Choose a word, a verse or a place that matters to you, and Maryam will build a work around it.</p>
              </div>
              <button className="btn btn--gold" onClick={() => { setEnquiry('Commission'); go('contact'); }}>Start a commission</button>
            </div>
            <ol className="steps">
              {STEPS.map((s, i) => (
                <li key={s.t} data-reveal style={{transitionDelay: `${i * 80}ms`}}>
                  <span className="steps__n">{i + 1}</span>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Contact enquiry={enquiry} setEnquiry={setEnquiry} />
      </main>

      <footer className="foot">
        <div className="foot__warp"><GridWarp text="Maryam" preset="night" theme={{background: '#0b0a09', ink: '#c9a24a'}} fontFamily="'Archivo', 'Inter', sans-serif" fontWeight={800} aspect={2.6} fontSize={0.5} tracking={-0.02} cells={44} /></div>
        <div className="wrap foot__row">
          <div>
            <p className="fine">Original artworks, signed by the artist. All images © Maryam.</p>
          </div>
          <nav aria-label="Footer">
            {NAV.map(([id, label]) => <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); go(id); }}>{label}</a>)}
            <a href={SITE.instagram} target="_blank" rel="noreferrer">Instagram</a>
          </nav>
        </div>
      </footer>

      {open && (
        <Lightbox list={open.list} index={open.i} onClose={() => setOpen(null)} onMove={(i) => setOpen({...open, i})} onEnquire={enquire} />
      )}
    </>
  );
}


function Contact({enquiry, setEnquiry}: {enquiry: string; setEnquiry: (s: string) => void}) {
  const [sent, setSent] = useState<'idle' | 'sending' | 'done' | 'demo' | 'error'>('idle');

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!SITE.formEndpoint) { setSent('demo'); return; }
    setSent('sending');
    try {
      const res = await fetch(SITE.formEndpoint, {method: 'POST', body: new FormData(e.currentTarget), headers: {Accept: 'application/json'}});
      setSent(res.ok ? 'done' : 'error');
    } catch { setSent('error'); }
  };

  return (
    <section id="contact" className="band contact">
      <div className="wrap contact__grid">
        <div data-reveal>
          <p className="tag">05 — Contact</p>
          <h2>Collect, commission or visit.</h2>
          <p className="sub">Ask about a piece, arrange a studio visit or begin a commission. Maryam replies personally.</p>
          <dl className="contact__list">
            <div><dt>Email</dt><dd>{SITE.email}</dd></div>
            <div><dt>Studio</dt><dd>{SITE.studio}</dd></div>
            <div><dt>Instagram</dt><dd><a href={SITE.instagram} target="_blank" rel="noreferrer">{SITE.instagramHandle}</a></dd></div>
          </dl>
          <p className="fine">Sample contact details, to be replaced.</p>
        </div>

        {sent === 'done' || sent === 'demo' ? (
          <div className="form form--done" role="status">
            <h3>Thank you.</h3>
            <p>{sent === 'done'
              ? 'Your message is on its way. Maryam will be in touch soon.'
              : 'This preview isn’t connected to an inbox yet, so nothing was sent. Once a form service is set up, enquiries will arrive by email.'}</p>
            <button className="btn btn--gold" onClick={() => setSent('idle')}>Write another</button>
          </div>
        ) : (
          <form className="form" onSubmit={submit} data-reveal>
            <div className="form__2">
              <label>Name<input name="name" required autoComplete="name" /></label>
              <label>Email<input name="email" type="email" required autoComplete="email" /></label>
            </div>
            <label>I’m interested in
              <select name="subject" value={enquiry} onChange={(e) => setEnquiry(e.target.value)}>
                <option value="">General enquiry</option>
                <option value="Commission">A commission</option>
                <option value="Studio visit">A studio visit</option>
                <optgroup label="A specific piece">
                  {ARTWORKS.map((a) => <option key={a.id} value={a.title}>{a.title}</option>)}
                </optgroup>
              </select>
            </label>
            <label>Message<textarea name="message" rows={5} required placeholder="Tell Maryam a little about what you’re looking for." /></label>
            <button className="btn btn--gold" disabled={sent === 'sending'}>{sent === 'sending' ? 'Sending…' : 'Send enquiry'}</button>
            {sent === 'error' && <p className="err">Something went wrong. Please email {SITE.email} directly.</p>}
          </form>
        )}
      </div>
    </section>
  );
}
