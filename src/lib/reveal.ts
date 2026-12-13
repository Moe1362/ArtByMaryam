import {useEffect} from 'react';

/** Fade/slide sections in as they enter. */
export function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('[data-reveal]:not(.in)');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const revealObs = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); revealObs.unobserve(e.target); }
    }, {threshold: 0.12});
    els.forEach((e) => revealObs.observe(e));
    return () => revealObs.disconnect();
  });
}
