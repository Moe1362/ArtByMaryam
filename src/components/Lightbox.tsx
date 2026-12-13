import {useEffect, useRef} from 'react';
import type {Artwork} from '../data/artworks';
import {full} from '../data/artworks';

interface Props {
  list: Artwork[];
  index: number;
  onClose: () => void;
  onMove: (i: number) => void;
  onEnquire: (a: Artwork) => void;
}

export function Lightbox({list, index, onClose, onMove, onEnquire}: Props) {
  const a = list[index];
  const closeRef = useRef<HTMLButtonElement>(null);
  const touch = useRef<number | null>(null);
  const prev = () => onMove((index - 1 + list.length) % list.length);
  const next = () => onMove((index + 1) % list.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    document.documentElement.classList.add('locked');
    closeRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('locked');
    };
  });

  if (!a) return null;
  return (
    <div className="lb" data-lenis-prevent role="dialog" aria-modal="true" aria-label={a.title}>
      <header className="lb__bar">
        <p className="lb__count">{String(index + 1).padStart(2, '0')} / {String(list.length).padStart(2, '0')}</p>
        <button ref={closeRef} className="lb__close" onClick={onClose} aria-label="Close">Close <span aria-hidden>✕</span></button>
      </header>
      <div className="lb__main">
        <div
          className="lb__stage"
          onClick={onClose}
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touch.current == null) return;
            const d = e.changedTouches[0].clientX - touch.current;
            if (Math.abs(d) > 50) (d < 0 ? next : prev)();
            touch.current = null;
          }}
        >
          <img key={a.id} className="lb__img" src={full(a.id)} alt={`${a.title}${a.year ? `, ${a.year}` : ''}. ${a.medium}.`} onClick={(e) => e.stopPropagation()} draggable={false} />
          <button className="lb__arrow lb__arrow--prev" onClick={(e) => { e.stopPropagation(); prev(); }} aria-label="Previous painting">←</button>
          <button className="lb__arrow lb__arrow--next" onClick={(e) => { e.stopPropagation(); next(); }} aria-label="Next painting">→</button>
        </div>
        <aside className="lb__info" key={a.id}>
          <p className="lb__series">{a.series}</p>
          <h3>{a.title}</h3>
          {a.persian && <p className="lb__fa" lang="fa">{a.persian}</p>}
          <dl className="lb__dl">
            {a.year && <div><dt>Year</dt><dd>{a.year}</dd></div>}
            <div><dt>Medium</dt><dd>{a.medium}</dd></div>
            {a.size && <div><dt>Size</dt><dd>{a.size}</dd></div>}
            <div><dt>Edition</dt><dd>Original, signed</dd></div>
          </dl>
          <p className="lb__note">{a.note}</p>
          {a.price && !a.sold && <p className="lb__price">{a.price}</p>}
          <button className="lb__cta" onClick={() => onEnquire(a)}>
            {a.sold ? 'Ask about similar work' : 'Enquire about this work'} <span aria-hidden>→</span>
          </button>
        </aside>
      </div>
    </div>
  );
}
