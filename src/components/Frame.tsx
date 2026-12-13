import {useState} from 'react';
import {full, thumb, type Artwork} from '../data/artworks';

interface Props {
  a: Artwork;
  large?: boolean;
  eager?: boolean;
  className?: string;
}

/** A photographed artwork. Many photos already include the real frame, so it is shown as-is with a soft wall shadow. */
export function Art({a, large, eager, className = ''}: Props) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={`art ${loaded ? 'art--in' : ''} ${className}`} style={{aspectRatio: `${a.w} / ${a.h}`}}>
      <img
        src={large ? full(a.id) : thumb(a.id)}
        alt={`${a.title}${a.year ? `, ${a.year}` : ''}. ${a.medium}.`}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        onLoad={() => setLoaded(true)}
      />
    </div>
  );
}

export function meta(a: Artwork) {
  return [a.year, a.medium, a.size].filter(Boolean).join(' · ');
}
